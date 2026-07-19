import { describe, expect, it } from "vitest"
import {
  EMPTY_MARKET_SIGNALS,
  buildProtectionPlan,
  calculateRiskSummary,
  type MarketSignals,
  type PortfolioAsset,
} from "../lib/shieldx"

const btcAsset: PortfolioAsset = {
  symbol: "BTC",
  name: "Bitcoin",
  venueSymbol: "vBTC_vUSDC",
  allocation: 100,
  price: 64_000,
  change24h: -2.5,
  volatility24h: 5,
  liquidityUsd: 2_000_000,
  sector: "Store of value",
  source: "SoDEX + SoSoValue",
}

function marketSignals(overrides: Partial<MarketSignals> = {}): MarketSignals {
  return {
    condition: "Mixed",
    sodexLiquidityUsd: 2_000_000,
    sodexVolatility: 5,
    perpsLiquidityUsd: 10_000_000,
    hedgeCoveragePct: 100,
    ssiDrawdownPct: 0,
    etfNetFlowUsd: 2_000_000,
    sentiment: "Neutral",
    hotNews: ["Bitcoin ETF inflow improves market tone"],
    macroEvents: [],
    macroRiskLevel: "Calm",
    indices: [],
    perps: [
      {
        symbol: "BTC-USD",
        baseSymbol: "BTC",
        markPrice: 64_000,
        indexPrice: 64_000,
        change24h: -2.3,
        fundingRatePct: 0.01,
        openInterestUsd: 10_000_000,
      },
    ],
    sources: {
      sodex: "live",
      sodexPerps: "live",
      sosovalue: "live",
      sosovalueIndexes: "live",
      sosovalueMacro: "live",
    },
    ...overrides,
  }
}

describe("ShieldX risk model", () => {
  it("does not prepare protection orders without live SoDEX spot data", () => {
    const plan = buildProtectionPlan("balanced", [btcAsset], EMPTY_MARKET_SIGNALS)

    expect(plan.orders).toHaveLength(0)
    expect(plan.risk.level).toBe("Unavailable")
    expect(plan.stablecoinTargetPct).toBe(0)
  })

  it("prepares stops, hedge, and stable rotation from live sources", () => {
    const plan = buildProtectionPlan("balanced", [btcAsset], marketSignals())

    expect(plan.orders.map((order) => order.orderType)).toEqual(["TRAILING_STOP", "PERP_HEDGE", "STABLE_ROTATION"])
    expect(plan.hedgeCount).toBe(1)
    expect(plan.stopLossCount).toBe(1)
  })

  it("does not prepare protection orders without required SoSoValue intelligence", () => {
    const plan = buildProtectionPlan(
      "balanced",
      [btcAsset],
      marketSignals({
        sources: {
          sodex: "live",
          sodexPerps: "live",
          sosovalue: "error",
          sosovalueIndexes: "live",
          sosovalueMacro: "live",
        },
      }),
    )

    expect(plan.orders).toHaveLength(0)
    expect(plan.stablecoinTargetPct).toBe(0)
  })

  it("raises risk when high-importance macro events are near", () => {
    const calmRisk = calculateRiskSummary([btcAsset], marketSignals())
    const elevatedRisk = calculateRiskSummary(
      [btcAsset],
      marketSignals({
        macroRiskLevel: "Elevated",
        macroEvents: [
          {
            date: "2026-07-20",
            events: ["CPI", "FOMC Rate Decision"],
            daysAway: 2,
            importance: "high",
          },
        ],
      }),
    )

    expect(elevatedRisk.score).toBeGreaterThan(calmRisk.score)
    expect(elevatedRisk.contributions.some((item) => item.id === "macro-calendar")).toBe(true)
    expect(elevatedRisk.stressScenarios.some((item) => item.id === "macro-event")).toBe(true)
  })

  it("keeps an uncertainty buffer when macro is unavailable", () => {
    const risk = calculateRiskSummary(
      [btcAsset],
      marketSignals({
        macroRiskLevel: "Unavailable",
        macroEvents: [],
        sources: {
          sodex: "live",
          sodexPerps: "live",
          sosovalue: "live",
          sosovalueIndexes: "live",
          sosovalueMacro: "error",
        },
      }),
    )

    const macro = risk.contributions.find((item) => item.id === "macro-calendar")
    expect(macro?.points).toBe(3)
    expect(macro?.detail).toContain("unavailable")
  })
})
