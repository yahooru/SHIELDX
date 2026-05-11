import { NextResponse } from "next/server"
import {
  EMPTY_MARKET_SIGNALS,
  calculateRiskSummary,
  type DataSourceStatus,
  type MarketSignals,
  type PortfolioAsset,
} from "@/lib/shieldx"

export const dynamic = "force-dynamic"

const SOSOVALUE_BASE_URL = "https://openapi.sosovalue.com/openapi/v1"

const SODEX_ENDPOINTS = {
  mainnet: "https://mainnet-gw.sodex.dev/api/v1/spot",
  testnet: "https://testnet-gw.sodex.dev/api/v1/spot",
}

const TARGET_SYMBOLS = ["vBTC_vUSDC", "vETH_vUSDC", "vSOL_vUSDC", "vMEMEssi_vUSDC"]

interface SoDexTicker {
  symbol: string
  lastPx: string
  openPx: string
  highPx: string
  lowPx: string
  quoteVolume: string
  changePct: number
}

interface SoSoCurrency {
  currency_id: string
  symbol: string
  name: string
}

interface SoSoSnapshot {
  price?: number
  change_pct_24h?: number
  turnover_24h?: number
  high_24h?: number
  low_24h?: number
}

interface SoSoIntel {
  status: "live" | "unconfigured" | "error"
  snapshots: Record<string, SoSoSnapshot>
  etfNetFlowUsd: number | null
  hotNews: string[]
  message?: string
}

let cachedSoSoIntel: { expiresAt: number; data: SoSoIntel } | null = null
let lastGoodSoSoIntel: SoSoIntel | null = null

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url)
  const env = searchParams.get("env") === "testnet" ? "testnet" : "mainnet"
  const endpoint = SODEX_ENDPOINTS[env]

  const [sodexResult, sosovalueResult] = await Promise.allSettled([fetchSoDexTickers(endpoint), fetchSoSoValueIntel()])

  const sodexTickers = sodexResult.status === "fulfilled" ? sodexResult.value : []
  const sosovalue = sosovalueResult.status === "fulfilled" ? sosovalueResult.value : null

  const assets = buildPortfolioAssets(sodexTickers, sosovalue?.snapshots)
  const sodexStatus: DataSourceStatus =
    sodexResult.status === "rejected" ? "error" : sodexTickers.length > 0 ? "live" : "unavailable"
  const signals = buildMarketSignals(sodexTickers, assets, sosovalue, sodexStatus)
  const risk = calculateRiskSummary(assets, signals)

  return NextResponse.json(
    {
      generatedAt: new Date().toISOString(),
      environment: env,
      assets,
      signals,
      risk,
    },
    {
      headers: {
        "Cache-Control": "no-store",
      },
    },
  )
}

async function fetchSoDexTickers(endpoint: string): Promise<SoDexTicker[]> {
  const payload = await fetchJson(`${endpoint}/markets/tickers`)
  const data = unwrap(payload)
  return Array.isArray(data) ? data : []
}

async function fetchSoSoValueIntel(): Promise<SoSoIntel> {
  const apiKey = process.env.SOSOVALUE_API_KEY

  if (!apiKey) {
    return {
      status: "unconfigured",
      snapshots: {},
      etfNetFlowUsd: null,
      hotNews: [],
      message: "Set SOSOVALUE_API_KEY on the server to enable live SoSoValue intelligence.",
    }
  }

  if (cachedSoSoIntel && cachedSoSoIntel.expiresAt > Date.now()) {
    return cachedSoSoIntel.data
  }

  try {
    const headers = {
      Accept: "application/json",
      "x-soso-api-key": apiKey,
    }

    const currenciesPayload = await fetchJson(`${SOSOVALUE_BASE_URL}/currencies`, headers)
    const currencies = (unwrap(currenciesPayload) ?? []) as SoSoCurrency[]
    const selected = ["BTC", "ETH", "SOL"].flatMap((symbol) => {
      const match = currencies.find((currency) => currency.symbol?.toUpperCase() === symbol)
      return match ? [match] : []
    })

    const [snapshotResults, etfResult, newsResult] = await Promise.all([
      Promise.allSettled(
        selected.map(async (currency) => {
          const payload = await fetchJson(`${SOSOVALUE_BASE_URL}/currencies/${currency.currency_id}/market-snapshot`, headers)
          return [currency.symbol.toUpperCase(), unwrap(payload) as SoSoSnapshot] as const
        }),
      ),
      fetchJson(`${SOSOVALUE_BASE_URL}/etfs/IBIT/market-snapshot`, headers).catch(() => null),
      fetchJson(`${SOSOVALUE_BASE_URL}/news/hot?page_size=5`, headers).catch(() => null),
    ])

    const snapshots = Object.fromEntries(
      snapshotResults
        .filter((result): result is PromiseFulfilledResult<readonly [string, SoSoSnapshot]> => result.status === "fulfilled")
        .map((result) => result.value),
    )

    const etf = unwrap(etfResult) as { net_inflow?: number } | null
    const news = unwrap(newsResult) as { list?: Array<{ title?: string }> } | Array<{ title?: string }> | null
    const newsItems = Array.isArray(news) ? news : news && "list" in news && Array.isArray(news.list) ? news.list : []

    const data: SoSoIntel = {
      status: "live",
      snapshots,
      etfNetFlowUsd: typeof etf?.net_inflow === "number" ? etf.net_inflow : null,
      hotNews: newsItems
        .map((item: { title?: string }) => item.title)
        .filter((title): title is string => Boolean(title))
        .slice(0, 4),
    }

    cachedSoSoIntel = {
      data,
      expiresAt: Date.now() + 60_000,
    }
    lastGoodSoSoIntel = data

    return data
  } catch (error) {
    if (lastGoodSoSoIntel) {
      const data: SoSoIntel = {
        ...lastGoodSoSoIntel,
        status: "live",
        message: "Using recently cached SoSoValue intelligence while the API cools down.",
      }

      cachedSoSoIntel = {
        data,
        expiresAt: Date.now() + 30_000,
      }

      return data
    }

    return {
      status: "error",
      snapshots: {},
      etfNetFlowUsd: null,
      hotNews: [],
      message: error instanceof Error ? error.message : "Unknown SoSoValue error",
    }
  }
}

function buildPortfolioAssets(tickers: SoDexTicker[], snapshots: Record<string, SoSoSnapshot> = {}): PortfolioAsset[] {
  const selected = selectTickers(tickers)

  if (selected.length === 0) {
    return []
  }

  const rawAssets = selected.map((ticker) => {
    const symbol = displaySymbol(ticker.symbol)
    const snapshot = snapshots[symbol]
    const price = toNumber(snapshot?.price) || toNumber(ticker.lastPx) || 0
    const high = toNumber(snapshot?.high_24h) || toNumber(ticker.highPx) || price
    const low = toNumber(snapshot?.low_24h) || toNumber(ticker.lowPx) || price
    const change = normalizeChange(snapshot?.change_pct_24h ?? ticker.changePct ?? 0)
    const volatility = price > 0 ? Math.abs(((high - low) / price) * 100) : Math.abs(change) * 1.5

    return {
      symbol,
      name: assetName(symbol),
      venueSymbol: ticker.symbol,
      allocation: 0,
      price,
      change24h: change,
      volatility24h: Number(volatility.toFixed(2)),
      liquidityUsd: toNumber(ticker.quoteVolume),
      sector: assetSector(symbol),
      source: snapshot ? "SoSoValue + SoDEX" : "SoDEX",
    }
  })

  const totalLiquidity = rawAssets.reduce((sum, asset) => sum + asset.liquidityUsd, 0)
  const equalWeight = rawAssets.length > 0 ? Math.round(100 / rawAssets.length) : 0

  return rawAssets.map((asset) => ({
    ...asset,
    allocation: totalLiquidity > 0 ? Math.round((asset.liquidityUsd / totalLiquidity) * 100) : equalWeight,
  }))
}

function buildMarketSignals(
  tickers: SoDexTicker[],
  assets: PortfolioAsset[],
  sosovalue: Awaited<ReturnType<typeof fetchSoSoValueIntel>> | null,
  sodexStatus: DataSourceStatus,
): MarketSignals {
  if (sodexStatus !== "live" || assets.length === 0) {
    return {
      ...EMPTY_MARKET_SIGNALS,
      sources: {
        sodex: sodexStatus,
        sosovalue: sosovalue?.status ?? "unconfigured",
      },
      message: sodexStatus === "error" ? "SoDEX market data request failed." : "No live SoDEX market data was returned.",
    }
  }

  const selectedLiquidity = assets.reduce((sum, asset) => sum + asset.liquidityUsd, 0)
  const selectedVolatility =
    assets.length > 0 ? assets.reduce((sum, asset) => sum + Math.abs(asset.change24h) + asset.volatility24h, 0) / assets.length : 0
  const averageChange = assets.length > 0 ? assets.reduce((sum, asset) => sum + asset.change24h, 0) / assets.length : 0
  const topMarketVolatility =
    tickers.length > 0
      ? tickers
          .slice(0, 12)
          .reduce((sum, ticker) => sum + Math.abs(Number(ticker.changePct) || 0), 0) / Math.min(tickers.length, 12)
      : selectedVolatility

  const condition =
    averageChange < -2 || topMarketVolatility > 6 ? "Volatile" : averageChange > 1 && topMarketVolatility < 4 ? "Constructive" : "Mixed"

  const hotNews = sosovalue?.hotNews?.length ? sosovalue.hotNews : []
  const riskWords = /(outflow|sell|crash|liquidat|hack|risk|fall|drop|bear|fear)/i
  const positiveWords = /(inflow|rally|growth|approve|accumulat|record|bull)/i
  const riskMatches = hotNews.filter((title) => riskWords.test(title)).length
  const positiveMatches = hotNews.filter((title) => positiveWords.test(title)).length
  const sentiment = riskMatches > positiveMatches ? "Risk-off" : positiveMatches > riskMatches ? "Positive" : "Neutral"

  return {
    condition,
    sodexLiquidityUsd: Math.round(selectedLiquidity),
    sodexVolatility: Number(selectedVolatility.toFixed(2)),
    etfNetFlowUsd: sosovalue?.etfNetFlowUsd ?? null,
    sentiment,
    hotNews,
    sources: {
      sodex: sodexStatus,
      sosovalue: sosovalue?.status ?? "unconfigured",
    },
    message: sosovalue?.message,
  }
}

function selectTickers(tickers: SoDexTicker[]) {
  const bySymbol = new Map(tickers.map((ticker) => [ticker.symbol, ticker]))
  const directMatches = TARGET_SYMBOLS.flatMap((symbol) => {
    const ticker = bySymbol.get(symbol)
    return ticker ? [ticker] : []
  })

  if (directMatches.length >= 3) {
    return directMatches
  }

  const topByLiquidity = [...tickers]
    .filter((ticker) => ticker.symbol.endsWith("_vUSDC"))
    .sort((a, b) => toNumber(b.quoteVolume) - toNumber(a.quoteVolume))
    .slice(0, 4)

  return topByLiquidity.length > 0 ? topByLiquidity : directMatches
}

async function fetchJson(url: string, headers: HeadersInit = { Accept: "application/json" }) {
  const response = await fetch(url, {
    headers,
    cache: "no-store",
    signal: AbortSignal.timeout(12_000),
  })

  if (!response.ok) {
    throw new Error(`${response.status} ${response.statusText}`)
  }

  return response.json()
}

function unwrap(payload: unknown): unknown {
  if (payload && typeof payload === "object" && "data" in payload) {
    return (payload as { data: unknown }).data
  }

  return payload
}

function displaySymbol(venueSymbol: string) {
  const base = venueSymbol.split("_")[0]?.replace(/^v/, "") || venueSymbol

  if (base === "MEMEssi") return "MEME.ssi"
  if (base === "MAG7ssi") return "MAG7.ssi"

  return base.toUpperCase()
}

function assetName(symbol: string) {
  const names: Record<string, string> = {
    BTC: "Bitcoin",
    ETH: "Ethereum",
    SOL: "Solana",
    "MEME.ssi": "Meme Index",
    "MAG7.ssi": "MAG7 Index",
    SOSO: "SoSoValue",
    ARB: "Arbitrum",
  }

  return names[symbol] ?? symbol
}

function assetSector(symbol: string) {
  const sectors: Record<string, string> = {
    BTC: "Store of value",
    ETH: "Smart contracts",
    SOL: "High beta L1",
    "MEME.ssi": "Speculative index",
    "MAG7.ssi": "Equity index",
    SOSO: "Exchange token",
  }

  return sectors[symbol] ?? "Altcoin exposure"
}

function normalizeChange(value: number) {
  const numeric = Number(value) || 0
  return numeric
}

function toNumber(value: unknown) {
  const numeric = Number(value)
  return Number.isFinite(numeric) ? numeric : 0
}
