import { NextResponse } from "next/server"
import {
  EMPTY_MARKET_SIGNALS,
  calculateRiskSummary,
  type DataSourceStatus,
  type IndexConstituent,
  type IndexSignal,
  type MacroEventSignal,
  type MarketSignals,
  type PerpsSignal,
  type PortfolioAsset,
} from "@/lib/shieldx"
import { checkRateLimit, rateLimitKey } from "@/lib/rate-limit"
import { parseShieldXEnvironment } from "@/lib/shieldx-env"

export const dynamic = "force-dynamic"
export const maxDuration = 30

const SOSOVALUE_BASE_URL = readUrlEnv("SOSOVALUE_API_BASE_URL", "https://openapi.sosovalue.com/openapi/v1")
const SOSOVALUE_NEWS_LANGUAGE = normalizeNewsLanguage(process.env.SOSOVALUE_NEWS_LANGUAGE)
const SOSOVALUE_PROVIDER_RATE_LIMIT = 16

const SODEX_ENDPOINTS = {
  mainnet: {
    spot: readUrlEnv("SODEX_MAINNET_SPOT_URL", "https://mainnet-gw.sodex.dev/api/v1/spot"),
    perps: readUrlEnv("SODEX_MAINNET_PERPS_URL", "https://mainnet-gw.sodex.dev/api/v1/perps"),
  },
  testnet: {
    spot: readUrlEnv("SODEX_TESTNET_SPOT_URL", "https://testnet-gw.sodex.dev/api/v1/spot"),
    perps: readUrlEnv("SODEX_TESTNET_PERPS_URL", "https://testnet-gw.sodex.dev/api/v1/perps"),
  },
}

const DEFAULT_SPOT_SYMBOLS = ["vBTC_vUSDC", "vETH_vUSDC", "vSOL_vUSDC", "vMAG7ssi_vUSDC", "vMEMEssi_vUSDC"]
const DEFAULT_PERPS_SYMBOLS = ["BTC-USD", "ETH-USD", "SOL-USD", "DOGE-USD", "1000PEPE-USD", "LINK-USD", "AAVE-USD", "XRP-USD"]
const DEFAULT_INDEX_TARGETS = [
  { ticker: "ssiMAG7", name: "MAG7.ssi", venueSymbol: "vMAG7ssi_vUSDC" },
  { ticker: "ssiMeme", name: "MEME.ssi", venueSymbol: "vMEMEssi_vUSDC" },
]

const TARGET_SPOT_SYMBOLS = parseCsvEnv(process.env.SHIELDX_SPOT_SYMBOLS, DEFAULT_SPOT_SYMBOLS)
const TARGET_PERPS_SYMBOLS = parseCsvEnv(process.env.SHIELDX_PERPS_SYMBOLS, DEFAULT_PERPS_SYMBOLS)
const SOSOVALUE_INDEX_TARGETS = parseIndexTargetsEnv(process.env.SOSOVALUE_INDEX_TARGETS, DEFAULT_INDEX_TARGETS)

interface SoDexTicker {
  symbol: string
  lastPx: string
  openPx: string
  highPx: string
  lowPx: string
  quoteVolume: string
  changePct: number
  fundingRate?: string
  indexPrice?: string
  markPrice?: string
  openInterest?: string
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

interface SoSoMacroEvent {
  date?: string
  events?: unknown
}

interface SoSoIntel {
  status: "live" | "unconfigured" | "error"
  indexStatus: DataSourceStatus
  macroStatus: DataSourceStatus
  snapshots: Record<string, SoSoSnapshot>
  indices: IndexSignal[]
  macroEvents: MacroEventSignal[]
  macroRiskLevel: MarketSignals["macroRiskLevel"]
  etfNetFlowUsd: number | null
  hotNews: string[]
  messages: string[]
}

let cachedSoSoIntel: { expiresAt: number; data: SoSoIntel } | null = null
let cachedCurrencies: { expiresAt: number; data: SoSoCurrency[] } | null = null
let pendingSoSoIntel: Promise<SoSoIntel> | null = null
let sosovalueRetryAfterUntil = 0

class ProviderRateLimitError extends Error {
  constructor(
    message: string,
    readonly retryAfterMs = 60_000,
  ) {
    super(message)
  }
}

export async function GET(request: Request) {
  const rateLimit = checkRateLimit(rateLimitKey(request, "market"), 12, 60_000)
  if (rateLimit.limited) {
    return NextResponse.json(
      { error: "Too many market refreshes. Please wait a moment and retry." },
      {
        status: 429,
        headers: {
          "Retry-After": Math.max(1, Math.ceil((rateLimit.resetAt - Date.now()) / 1000)).toString(),
          "Cache-Control": "no-store",
        },
      },
    )
  }

  const { searchParams } = new URL(request.url)
  const env = parseShieldXEnvironment(searchParams.get("env"))
  if (!env) {
    return NextResponse.json({ error: "Environment must be mainnet or testnet." }, { status: 400 })
  }

  const endpoints = SODEX_ENDPOINTS[env]

  const [spotResult, perpsResult, sosovalueResult] = await Promise.allSettled([
    fetchSoDexTickers(endpoints.spot, TARGET_SPOT_SYMBOLS),
    fetchSoDexTickers(endpoints.perps, TARGET_PERPS_SYMBOLS),
    fetchSoSoValueIntel(),
  ])

  const spotTickers = spotResult.status === "fulfilled" ? spotResult.value : []
  const perpsTickers = perpsResult.status === "fulfilled" ? perpsResult.value : []
  const sosovalue = sosovalueResult.status === "fulfilled" ? sosovalueResult.value : null

  const assets = buildPortfolioAssets(spotTickers, sosovalue?.snapshots, sosovalue?.indices)
  const spotStatus = getTickerStatus(spotResult, spotTickers)
  const perpsStatus = getTickerStatus(perpsResult, perpsTickers)
  const signals = buildMarketSignals(spotTickers, perpsTickers, assets, sosovalue, spotStatus, perpsStatus)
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

async function fetchSoDexTickers(endpoint: string, targetSymbols: string[]): Promise<SoDexTicker[]> {
  try {
    const payload = await fetchJson(`${endpoint}/markets/tickers`)
    const data = unwrap(payload)
    if (Array.isArray(data) && data.length > 0) return data as SoDexTicker[]
  } catch (error) {
    const fallback = await fetchTargetTickers(endpoint, targetSymbols)
    if (fallback.length > 0) return fallback
    throw error
  }

  return fetchTargetTickers(endpoint, targetSymbols)
}

async function fetchTargetTickers(endpoint: string, targetSymbols: string[]) {
  const results = await Promise.allSettled(
    targetSymbols.map(async (symbol) => {
      const payload = await fetchJson(`${endpoint}/markets/tickers?symbol=${encodeURIComponent(symbol)}`)
      const data = unwrap(payload)
      return Array.isArray(data) ? (data as SoDexTicker[]) : []
    }),
  )

  return results.flatMap((result) => (result.status === "fulfilled" ? result.value : []))
}

async function fetchSoSoValueIntel(): Promise<SoSoIntel> {
  const apiKey = readSecretEnv("SOSOVALUE_API_KEY")

  if (!apiKey) {
    return {
      status: "unconfigured",
      indexStatus: "unconfigured",
      macroStatus: "unconfigured",
      snapshots: {},
      indices: [],
      macroEvents: [],
      macroRiskLevel: "Unavailable",
      etfNetFlowUsd: null,
      hotNews: [],
      messages: ["Set SOSOVALUE_API_KEY on the server to enable live SoSoValue intelligence."],
    }
  }

  if (cachedSoSoIntel && cachedSoSoIntel.expiresAt > Date.now()) {
    return cachedSoSoIntel.data
  }

  if (sosovalueRetryAfterUntil > Date.now()) {
    const retrySeconds = Math.max(1, Math.ceil((sosovalueRetryAfterUntil - Date.now()) / 1000))
    return {
      status: "error",
      indexStatus: "error",
      macroStatus: "error",
      snapshots: {},
      indices: [],
      macroEvents: [],
      macroRiskLevel: "Unavailable",
      etfNetFlowUsd: null,
      hotNews: [],
      messages: [`SoSoValue provider cooldown is active. Retry after ${retrySeconds} seconds.`],
    }
  }

  if (pendingSoSoIntel) {
    return pendingSoSoIntel
  }

  pendingSoSoIntel = fetchFreshSoSoValueIntel(apiKey).finally(() => {
    pendingSoSoIntel = null
  })

  return pendingSoSoIntel
}

async function fetchFreshSoSoValueIntel(apiKey: string): Promise<SoSoIntel> {
  try {
    const headers = {
      Accept: "application/json",
      "x-soso-api-key": apiKey,
    }

    const messages: string[] = []

    let indices: IndexSignal[] = []
    let indexStatus: DataSourceStatus = "unavailable"
    try {
      indices = await fetchSoSoValueIndexes(headers)
      indexStatus = indices.length > 0 ? "live" : "unavailable"
    } catch (error) {
      indexStatus = "error"
      messages.push(`SoSoValue Indexes unavailable: ${error instanceof Error ? error.message : "request failed"}`)
    }

    let macroEvents: MacroEventSignal[] = []
    let macroStatus: DataSourceStatus = "unavailable"
    try {
      macroEvents = await fetchSoSoValueMacroEvents(headers)
      macroStatus = "live"
    } catch (error) {
      macroStatus = "error"
      messages.push(`SoSoValue Macro unavailable: ${error instanceof Error ? error.message : "request failed"}`)
    }

    let news: unknown = null
    try {
      const newsParams = new URLSearchParams({ page_size: "5" })
      if (SOSOVALUE_NEWS_LANGUAGE) newsParams.set("language", SOSOVALUE_NEWS_LANGUAGE)
      news = unwrap(await fetchSoSoValueJson(`/news/hot?${newsParams.toString()}`, headers))
    } catch (error) {
      messages.push(`SoSoValue hot news unavailable: ${error instanceof Error ? error.message : "request failed"}`)
    }

    let etf: { net_inflow?: number } | null = null
    try {
      etf = unwrap(await fetchSoSoValueJson("/etfs/IBIT/market-snapshot", headers)) as { net_inflow?: number } | null
    } catch (error) {
      messages.push(`SoSoValue ETF snapshot unavailable: ${error instanceof Error ? error.message : "request failed"}`)
    }

    const snapshotEntries: Array<readonly [string, SoSoSnapshot]> = []
    try {
      const currencies = await fetchSoSoValueCurrencies(headers)
      const selected = ["BTC", "ETH", "SOL"].flatMap((symbol) => {
        const match = currencies.find((currency) => currency.symbol?.toUpperCase() === symbol)
        return match ? [match] : []
      })

      for (const currency of selected) {
        try {
          const payload = await fetchSoSoValueJson(`/currencies/${encodeURIComponent(currency.currency_id)}/market-snapshot`, headers)
          snapshotEntries.push([currency.symbol.toUpperCase(), unwrap(payload) as SoSoSnapshot])
        } catch (error) {
          messages.push(`SoSoValue ${currency.symbol.toUpperCase()} snapshot unavailable: ${error instanceof Error ? error.message : "request failed"}`)
        }
      }
    } catch (error) {
      messages.push(`SoSoValue currency list unavailable: ${error instanceof Error ? error.message : "request failed"}`)
    }

    const snapshots = Object.fromEntries(snapshotEntries)
    const newsItems = extractNewsItems(news)
    const hasLiveIntel = Object.keys(snapshots).length > 0 || etf !== null || newsItems.length > 0 || indices.length > 0 || macroEvents.length > 0

    const data: SoSoIntel = {
      status: hasLiveIntel ? "live" : "error",
      indexStatus,
      macroStatus,
      snapshots,
      indices,
      macroEvents,
      macroRiskLevel: getMacroRiskLevel(macroEvents, macroStatus),
      etfNetFlowUsd: typeof etf?.net_inflow === "number" ? etf.net_inflow : null,
      hotNews: newsItems
        .map((item) => item.title)
        .filter((title): title is string => Boolean(title))
        .slice(0, 4),
      messages,
    }

    cachedSoSoIntel = {
      data,
      expiresAt: Date.now() + 70_000,
    }

    return data
  } catch (error) {
    const data: SoSoIntel = {
      status: "error",
      indexStatus: "error",
      macroStatus: "error",
      snapshots: {},
      indices: [],
      macroEvents: [],
      macroRiskLevel: "Unavailable",
      etfNetFlowUsd: null,
      hotNews: [],
      messages: [error instanceof Error ? error.message : "Unknown SoSoValue error"],
    }
    if (error instanceof ProviderRateLimitError) {
      sosovalueRetryAfterUntil = Date.now() + error.retryAfterMs
    }

    cachedSoSoIntel = {
      data,
      expiresAt: Date.now() + (error instanceof ProviderRateLimitError ? Math.min(error.retryAfterMs, 60_000) : 30_000),
    }
    return data
  }
}

async function fetchSoSoValueCurrencies(headers: HeadersInit) {
  if (cachedCurrencies && cachedCurrencies.expiresAt > Date.now()) {
    return cachedCurrencies.data
  }

  const currenciesPayload = await fetchSoSoValueJson("/currencies", headers)
  const currencies = asArray<SoSoCurrency>(unwrap(currenciesPayload))
  cachedCurrencies = {
    data: currencies,
    expiresAt: Date.now() + 5 * 60_000,
  }
  return currencies
}

async function fetchSoSoValueIndexes(headers: HeadersInit): Promise<IndexSignal[]> {
  const listPayload = await fetchSoSoValueJson("/indices", headers)
  const availableTickers = asArray<string>(unwrap(listPayload))
  const availableByLower = new Map(availableTickers.map((ticker) => [ticker.toLowerCase(), ticker]))
  const targets = SOSOVALUE_INDEX_TARGETS.flatMap((target) => {
    const apiTicker = availableByLower.get(target.ticker.toLowerCase())
    return availableByLower.size === 0 || apiTicker ? [{ ...target, apiTicker: apiTicker ?? target.ticker }] : []
  })

  const indices: IndexSignal[] = []
  for (const target of targets) {
    try {
      const indexTicker = encodeURIComponent(target.apiTicker)
      const snapshot = unwrap(await fetchSoSoValueJson(`/indices/${indexTicker}/market-snapshot`, headers))
      let constituents: IndexConstituent[] = []

      try {
        const constituentsPayload = await fetchSoSoValueJson(`/indices/${indexTicker}/constituents`, headers)
        constituents = asArray<{ symbol?: string; weight?: number }>(unwrap(constituentsPayload)).map<IndexConstituent>((item) => ({
          symbol: String(item.symbol ?? "").toUpperCase(),
          weight: toNumber(item.weight),
        }))
      } catch {
        constituents = []
      }

      indices.push({
        ticker: target.apiTicker,
        name: target.name,
        venueSymbol: target.venueSymbol,
        price: pickNumber(snapshot, ["price"]),
        change24h: normalizeRatioPercent(pickNumber(snapshot, ["change_pct_24h", "24h_change_pct"])),
        roi7d: nullableRatioPercent(pickNumber(snapshot, ["roi_7d", "7day_roi"])),
        roi1m: nullableRatioPercent(pickNumber(snapshot, ["roi_1m", "1month_roi"])),
        roi3m: nullableRatioPercent(pickNumber(snapshot, ["roi_3m", "3month_roi"])),
        roi1y: nullableRatioPercent(pickNumber(snapshot, ["roi_1y", "1year_roi"])),
        ytd: nullableRatioPercent(pickNumber(snapshot, ["ytd"])),
        constituents,
        source: "SoSoValue Index",
      })
    } catch {
      continue
    }
  }

  if (indices.length === 0) {
    throw new Error("No target SSI index snapshots returned.")
  }

  return indices
}

async function fetchSoSoValueMacroEvents(headers: HeadersInit): Promise<MacroEventSignal[]> {
  const payload = await fetchSoSoValueJson("/macro/events", headers)
  const items = asArray<SoSoMacroEvent>(unwrap(payload))
  return items.flatMap(toMacroEventSignal).sort((a, b) => a.daysAway - b.daysAway || a.date.localeCompare(b.date)).slice(0, 8)
}

function buildPortfolioAssets(
  tickers: SoDexTicker[],
  snapshots: Record<string, SoSoSnapshot> = {},
  indices: IndexSignal[] = [],
): PortfolioAsset[] {
  const selected = selectTickers(tickers)

  if (selected.length === 0) {
    return []
  }

  const indexByVenueSymbol = new Map(indices.flatMap((index) => (index.venueSymbol ? [[index.venueSymbol, index] as const] : [])))
  const rawAssets = selected.map((ticker) => {
    const symbol = displaySymbol(ticker.symbol)
    const snapshot = snapshots[symbol]
    const index = indexByVenueSymbol.get(ticker.symbol)
    const price = toNumber(ticker.lastPx) || toNumber(snapshot?.price) || toNumber(index?.price) || 0
    const high = toNumber(ticker.highPx) || toNumber(snapshot?.high_24h) || price
    const low = toNumber(ticker.lowPx) || toNumber(snapshot?.low_24h) || price
    const snapshotChange = pickNumber(snapshot, ["change_pct_24h", "24h_change_pct"])
    const change = index
      ? index.change24h
      : Number.isFinite(snapshotChange)
        ? normalizeRatioPercent(snapshotChange)
        : normalizePercent(ticker.changePct)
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
      source: index ? "SoDEX + SoSoValue Index" : snapshot ? "SoDEX + SoSoValue" : "SoDEX",
      indexTicker: index?.ticker,
      roi7d: index?.roi7d,
      roi1m: index?.roi1m,
      constituents: index?.constituents,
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
  spotTickers: SoDexTicker[],
  perpsTickers: SoDexTicker[],
  assets: PortfolioAsset[],
  sosovalue: SoSoIntel | null,
  spotStatus: DataSourceStatus,
  perpsStatus: DataSourceStatus,
): MarketSignals {
  if (spotStatus !== "live" || assets.length === 0) {
    return {
      ...EMPTY_MARKET_SIGNALS,
      sources: {
        sodex: spotStatus,
        sodexPerps: perpsStatus,
        sosovalue: sosovalue?.status ?? "unconfigured",
        sosovalueIndexes: sosovalue?.indexStatus ?? "unconfigured",
        sosovalueMacro: sosovalue?.macroStatus ?? "unconfigured",
      },
      macroEvents: sosovalue?.macroEvents ?? [],
      macroRiskLevel: sosovalue?.macroRiskLevel ?? "Unavailable",
      message: spotStatus === "error" ? "SoDEX market data request failed." : "No live SoDEX market data was returned.",
      sourceMessages: [
        spotStatus === "error" ? "SoDEX spot request failed." : "SoDEX spot returned no tradable target markets.",
        ...(sosovalue?.messages ?? []),
      ],
    }
  }

  const perps = buildPerpsSignals(perpsTickers, assets)
  const perpsByBase = new Map(perpsTickers.map((ticker) => [perpsBaseSymbol(ticker.symbol), ticker]))
  const hedgeCoveragePct = Math.round(
    assets.reduce((sum, asset) => sum + (perpsByBase.has(toPerpsBaseSymbol(asset.symbol)) ? asset.allocation : 0), 0),
  )
  const selectedLiquidity = assets.reduce((sum, asset) => sum + asset.liquidityUsd, 0)
  const selectedVolatility = assets.reduce((sum, asset) => sum + Math.abs(asset.change24h) + asset.volatility24h, 0) / assets.length
  const averageChange = assets.reduce((sum, asset) => sum + asset.change24h, 0) / assets.length
  const topMarketVolatility =
    spotTickers.length > 0
      ? spotTickers.slice(0, 12).reduce((sum, ticker) => sum + Math.abs(normalizePercent(ticker.changePct)), 0) / Math.min(spotTickers.length, 12)
      : selectedVolatility
  const ssiDrawdownPct = Math.max(0, ...((sosovalue?.indices ?? []).map((index) => -index.change24h)))

  const condition =
    averageChange < -2 || topMarketVolatility > 6 || ssiDrawdownPct > 6
      ? "Volatile"
      : averageChange > 1 && topMarketVolatility < 4
        ? "Constructive"
        : "Mixed"

  const hotNews = sosovalue?.hotNews?.length ? sosovalue.hotNews : []
  const riskWords = /(outflow|sell|crash|liquidat|hack|risk|fall|drop|bear|fear|cascade|debt|default|流出|抛售|崩盘|清算|黑客|风险|下跌|暴跌|熊市|恐慌|违约)/i
  const positiveWords = /(inflow|rally|growth|approve|accumulat|record|bull|recover|流入|反弹|增长|批准|增持|新高|牛市|复苏|回升)/i
  const riskMatches = hotNews.filter((title) => riskWords.test(title)).length
  const positiveMatches = hotNews.filter((title) => positiveWords.test(title)).length
  const sentiment = riskMatches > positiveMatches ? "Risk-off" : positiveMatches > riskMatches ? "Positive" : "Neutral"

  return {
    condition,
    sodexLiquidityUsd: Math.round(selectedLiquidity),
    sodexVolatility: Number(selectedVolatility.toFixed(2)),
    perpsLiquidityUsd: Math.round(perps.reduce((sum, market) => sum + market.openInterestUsd, 0)),
    hedgeCoveragePct,
    ssiDrawdownPct: Number(ssiDrawdownPct.toFixed(2)),
    etfNetFlowUsd: sosovalue?.etfNetFlowUsd ?? null,
    sentiment,
    hotNews,
    macroEvents: sosovalue?.macroEvents ?? [],
    macroRiskLevel: sosovalue?.macroRiskLevel ?? "Unavailable",
    indices: sosovalue?.indices ?? [],
    perps,
    sources: {
      sodex: spotStatus,
      sodexPerps: perpsStatus,
      sosovalue: sosovalue?.status ?? "unconfigured",
      sosovalueIndexes: sosovalue?.indexStatus ?? "unconfigured",
      sosovalueMacro: sosovalue?.macroStatus ?? "unconfigured",
    },
    message: sosovalue?.messages[0],
    sourceMessages: sosovalue?.messages,
  }
}

function buildPerpsSignals(tickers: SoDexTicker[], assets: PortfolioAsset[]): PerpsSignal[] {
  const assetBases = new Set(assets.map((asset) => toPerpsBaseSymbol(asset.symbol)))
  const selected = [...tickers]
    .filter((ticker) => TARGET_PERPS_SYMBOLS.includes(ticker.symbol) || assetBases.has(perpsBaseSymbol(ticker.symbol)))
    .sort((a, b) => toNumber(b.quoteVolume) - toNumber(a.quoteVolume))
    .slice(0, 10)

  return selected.map((ticker) => ({
    symbol: ticker.symbol,
    baseSymbol: perpsBaseSymbol(ticker.symbol),
    markPrice: toNumber(ticker.markPrice) || toNumber(ticker.lastPx),
    indexPrice: toNumber(ticker.indexPrice) || toNumber(ticker.lastPx),
    change24h: normalizePercent(ticker.changePct),
    fundingRatePct: toNumber(ticker.fundingRate) * 100,
    openInterestUsd: (toNumber(ticker.openInterest) || 0) * (toNumber(ticker.markPrice) || toNumber(ticker.lastPx) || 0),
  }))
}

function selectTickers(tickers: SoDexTicker[]) {
  const bySymbol = new Map(tickers.map((ticker) => [ticker.symbol, ticker]))
  const directMatches = TARGET_SPOT_SYMBOLS.flatMap((symbol) => {
    const ticker = bySymbol.get(symbol)
    return ticker ? [ticker] : []
  })

  if (directMatches.length >= 3) {
    return directMatches
  }

  const topByLiquidity = [...tickers]
    .filter((ticker) => ticker.symbol.endsWith("_vUSDC"))
    .sort((a, b) => toNumber(b.quoteVolume) - toNumber(a.quoteVolume))
    .slice(0, 5)

  return topByLiquidity.length > 0 ? topByLiquidity : directMatches
}

async function fetchJson(url: string, headers: HeadersInit = { Accept: "application/json" }, beforeAttempt?: () => void) {
  let lastError: unknown = null

  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      beforeAttempt?.()

      const response = await fetch(url, {
        headers: withDefaultHeaders(headers),
        cache: "no-store",
        signal: AbortSignal.timeout(15_000),
      })

      if (!response.ok) {
        if (response.status === 429) {
          throw new ProviderRateLimitError(`${response.status} ${response.statusText}`, parseRetryAfterMs(response.headers.get("Retry-After")))
        }

        throw new Error(`${response.status} ${response.statusText}`)
      }

      return unwrap(await response.json())
    } catch (error) {
      if (error instanceof ProviderRateLimitError) throw error

      lastError = error
      if (attempt < 2) {
        await wait(350 * (attempt + 1))
      }
    }
  }

  throw lastError instanceof Error ? lastError : new Error("Request failed")
}

async function fetchSoSoValueJson(path: string, headers: HeadersInit) {
  if (sosovalueRetryAfterUntil > Date.now()) {
    throw new ProviderRateLimitError("SoSoValue provider cooldown is active.", sosovalueRetryAfterUntil - Date.now())
  }

  try {
    return await fetchJson(`${SOSOVALUE_BASE_URL}${path}`, headers, () => {
      const quota = checkRateLimit("sosovalue-api-key", SOSOVALUE_PROVIDER_RATE_LIMIT, 60_000)
      if (quota.limited) {
        throw new ProviderRateLimitError(
          "SoSoValue provider rate-limit guard is active. Retry after the current minute window resets.",
          Math.max(1, quota.resetAt - Date.now()),
        )
      }
    })
  } catch (error) {
    if (error instanceof ProviderRateLimitError) {
      sosovalueRetryAfterUntil = Date.now() + error.retryAfterMs
    }
    throw error
  }
}

function getTickerStatus(result: PromiseSettledResult<SoDexTicker[]>, tickers: SoDexTicker[]): DataSourceStatus {
  if (result.status === "rejected") return "error"
  return tickers.length > 0 ? "live" : "unavailable"
}

function extractNewsItems(payload: unknown): Array<{ title?: string }> {
  if (Array.isArray(payload)) return payload as Array<{ title?: string }>
  if (payload && typeof payload === "object" && "list" in payload && Array.isArray((payload as { list?: unknown }).list)) {
    return (payload as { list: Array<{ title?: string }> }).list
  }
  return []
}

function unwrap(payload: unknown): unknown {
  if (payload && typeof payload === "object") {
    const record = payload as { code?: unknown; message?: unknown; data?: unknown }
    if ("code" in record && record.code !== 0 && record.code !== "0") {
      throw new Error(typeof record.message === "string" ? record.message : `Provider returned code ${String(record.code)}`)
    }

    if ("data" in record) {
      return record.data
    }
  }

  return payload
}

function displaySymbol(venueSymbol: string) {
  const base = venueSymbol.split("_")[0]?.replace(/^v/, "") || venueSymbol

  if (base === "MEMEssi") return "MEME.ssi"
  if (base === "MAG7ssi") return "MAG7.ssi"
  if (base === "WSOSO") return "SOSO"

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
    LINK: "Chainlink",
    XRP: "XRP",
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
    LINK: "Oracle infrastructure",
    XRP: "Payments",
  }

  return sectors[symbol] ?? "Altcoin exposure"
}

function asArray<T>(value: unknown): T[] {
  return Array.isArray(value) ? (value as T[]) : []
}

function nullableRatioPercent(value: number) {
  return Number.isFinite(value) ? normalizeRatioPercent(value) : null
}

function normalizeRatioPercent(value: unknown) {
  const numeric = toNumber(value)
  return Math.abs(numeric) <= 1 ? Number((numeric * 100).toFixed(4)) : numeric
}

function normalizePercent(value: unknown) {
  return toNumber(value)
}

function pickNumber(source: unknown, keys: string[]) {
  if (!source || typeof source !== "object") return Number.NaN
  const record = source as Record<string, unknown>
  for (const key of keys) {
    if (!(key in record) || record[key] === null || record[key] === "") continue
    const value = Number(record[key])
    if (Number.isFinite(value)) return value
  }
  return Number.NaN
}

function toNumber(value: unknown) {
  const numeric = Number(value)
  return Number.isFinite(numeric) ? numeric : 0
}

function toPerpsBaseSymbol(symbol: string) {
  return symbol.replace(".ssi", "").replace(/[^a-zA-Z0-9]/g, "").toUpperCase()
}

function perpsBaseSymbol(symbol: string) {
  const base = symbol.replace("-USD", "")
  if (base === "1000PEPE") return "PEPE"
  return base.toUpperCase()
}

function withDefaultHeaders(headers: HeadersInit) {
  const nextHeaders = new Headers(headers)
  if (!nextHeaders.has("Accept")) nextHeaders.set("Accept", "application/json")
  if (!nextHeaders.has("User-Agent")) nextHeaders.set("User-Agent", "ShieldX/1.0")
  return nextHeaders
}

function toMacroEventSignal(item: SoSoMacroEvent): MacroEventSignal[] {
  if (typeof item.date !== "string" || !Array.isArray(item.events)) return []

  const dateMs = Date.parse(`${item.date}T00:00:00.000Z`)
  if (!Number.isFinite(dateMs)) return []

  const today = new Date()
  const todayUtc = Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate())
  const daysAway = Math.ceil((dateMs - todayUtc) / 86_400_000)
  if (daysAway < 0 || daysAway > 21) return []

  const events = item.events.filter((event): event is string => typeof event === "string" && event.trim().length > 0).map((event) => event.trim())
  if (events.length === 0) return []

  return [
    {
      date: item.date,
      events,
      daysAway,
      importance: getMacroImportance(events),
    },
  ]
}

function getMacroRiskLevel(events: MacroEventSignal[], status: DataSourceStatus): MarketSignals["macroRiskLevel"] {
  if (status !== "live") return "Unavailable"
  if (events.some((event) => event.importance === "high" && event.daysAway <= 3)) return "Elevated"
  if (events.some((event) => event.importance !== "low" && event.daysAway <= 7)) return "Watch"
  return "Calm"
}

function getMacroImportance(events: string[]): MacroEventSignal["importance"] {
  const eventText = events.join(" ")
  if (/(cpi|pce|fomc|interest|rate|nonfarm|payroll|employment|unemployment|fed|gdp|inflation)/i.test(eventText)) {
    return "high"
  }

  if (/(ppi|retail|jobless|pmi|ism|minutes|consumer|confidence|auction|speech)/i.test(eventText)) {
    return "medium"
  }

  return "low"
}

function normalizeNewsLanguage(value: string | undefined) {
  const allowed = new Set(["en", "zh", "tc", "ja", "vi", "es", "pt", "ru", "tr", "fr"])
  const normalized = value?.trim().toLowerCase()
  return normalized && allowed.has(normalized) ? normalized : "en"
}

function parseCsvEnv(value: string | undefined, fallback: string[]) {
  const parsed =
    value
      ?.split(",")
      .map((item) => item.trim())
      .filter(Boolean) ?? []

  return parsed.length > 0 ? parsed : fallback
}

function parseIndexTargetsEnv(
  value: string | undefined,
  fallback: Array<{ ticker: string; name: string; venueSymbol: string }>,
) {
  const parsed =
    value
      ?.split(",")
      .flatMap((item) => {
        const [ticker, name, venueSymbol] = item.split(":").map((part) => part.trim())
        return ticker && name && venueSymbol ? [{ ticker, name, venueSymbol }] : []
      }) ?? []

  return parsed.length > 0 ? parsed : fallback
}

function readUrlEnv(name: string, fallback: string) {
  return readEnv(name, fallback).replace(/\/+$/, "")
}

function readSecretEnv(name: string) {
  const value = process.env[name]?.trim()
  return value && !isPlaceholderValue(value) ? value : ""
}

function readEnv(name: string, fallback: string) {
  const value = process.env[name]?.trim()
  return value && !isPlaceholderValue(value) ? value : fallback
}

function isPlaceholderValue(value: string) {
  return /^(your|replace|change)_/i.test(value) || value === "your_sosovalue_api_key_here"
}

function wait(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

function parseRetryAfterMs(value: string | null) {
  if (!value) return 60_000

  const seconds = Number(value)
  if (Number.isFinite(seconds) && seconds >= 0) return Math.max(1_000, seconds * 1_000)

  const date = Date.parse(value)
  if (Number.isFinite(date)) return Math.max(1_000, date - Date.now())

  return 60_000
}
