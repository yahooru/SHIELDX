import { NextResponse } from "next/server"
import { checkRateLimit, rateLimitKey } from "@/lib/rate-limit"

export const dynamic = "force-dynamic"

const SODEX_ENDPOINTS = {
  mainnet: {
    spot: process.env.SODEX_MAINNET_SPOT_URL ?? "https://mainnet-gw.sodex.dev/api/v1/spot",
    perps: process.env.SODEX_MAINNET_PERPS_URL ?? "https://mainnet-gw.sodex.dev/api/v1/perps",
  },
  testnet: {
    spot: process.env.SODEX_TESTNET_SPOT_URL ?? "https://testnet-gw.sodex.dev/api/v1/spot",
    perps: process.env.SODEX_TESTNET_PERPS_URL ?? "https://testnet-gw.sodex.dev/api/v1/perps",
  },
}

export async function GET(request: Request) {
  const rateLimit = checkRateLimit(rateLimitKey(request, "sodex-account"), 30, 60_000)
  if (rateLimit.limited) {
    return NextResponse.json(
      { error: "Too many account refreshes. Please wait a moment and retry." },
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
  const address = searchParams.get("address")?.trim()
  const env = searchParams.get("env") === "testnet" ? "testnet" : "mainnet"

  if (!address || !/^0x[a-fA-F0-9]{40}$/.test(address)) {
    return NextResponse.json({ error: "A valid EVM wallet address is required." }, { status: 400 })
  }

  const endpoints = SODEX_ENDPOINTS[env]
  const [spotState, spotOrders, perpsState, perpsOrders, perpsPositions] = await Promise.allSettled([
    fetchJson(`${endpoints.spot}/accounts/${address}/state`),
    fetchJson(`${endpoints.spot}/accounts/${address}/orders`),
    fetchJson(`${endpoints.perps}/accounts/${address}/state`),
    fetchJson(`${endpoints.perps}/accounts/${address}/orders`),
    fetchJson(`${endpoints.perps}/accounts/${address}/positions`),
  ])

  const spotErrors = collectErrors([spotState, spotOrders], "SoDEX spot account request failed")
  const perpsErrors = collectErrors([perpsState, perpsOrders, perpsPositions], "SoDEX perps account request failed")

  return NextResponse.json(
    {
      environment: env,
      source: "SoDEX",
      spot: {
        state: spotState.status === "fulfilled" ? unwrap(spotState.value) : null,
        openOrders: spotOrders.status === "fulfilled" ? unwrap(spotOrders.value) : null,
        errors: spotErrors,
      },
      perps: {
        state: perpsState.status === "fulfilled" ? unwrap(perpsState.value) : null,
        openOrders: perpsOrders.status === "fulfilled" ? unwrap(perpsOrders.value) : null,
        openPositions: perpsPositions.status === "fulfilled" ? unwrap(perpsPositions.value) : null,
        errors: perpsErrors,
      },
      state: spotState.status === "fulfilled" ? unwrap(spotState.value) : null,
      openOrders: spotOrders.status === "fulfilled" ? unwrap(spotOrders.value) : null,
      errors: [...spotErrors, ...perpsErrors],
    },
    {
      headers: {
        "Cache-Control": "no-store",
      },
    },
  )
}

async function fetchJson(url: string) {
  let lastError: unknown = null

  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      const response = await fetch(url, {
        headers: {
          Accept: "application/json",
          "User-Agent": "ShieldX/1.0",
        },
        cache: "no-store",
        signal: AbortSignal.timeout(12_000),
      })

      if (!response.ok) {
        throw new Error(`${response.status} ${response.statusText}`)
      }

      return unwrap(await response.json())
    } catch (error) {
      lastError = error
      if (attempt < 2) {
        await wait(300 * (attempt + 1))
      }
    }
  }

  throw lastError instanceof Error ? lastError : new Error("Request failed")
}

function collectErrors(results: PromiseSettledResult<unknown>[], fallback: string) {
  return results
    .filter((result): result is PromiseRejectedResult => result.status === "rejected")
    .map((result) => (result.reason instanceof Error ? result.reason.message : fallback))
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

function wait(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}
