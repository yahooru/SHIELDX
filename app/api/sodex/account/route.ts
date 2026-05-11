import { NextResponse } from "next/server"

export const dynamic = "force-dynamic"

const SODEX_ENDPOINTS = {
  mainnet: "https://mainnet-gw.sodex.dev/api/v1/spot",
  testnet: "https://testnet-gw.sodex.dev/api/v1/spot",
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url)
  const address = searchParams.get("address")?.trim()
  const env = searchParams.get("env") === "testnet" ? "testnet" : "mainnet"

  if (!address || !/^0x[a-fA-F0-9]{40}$/.test(address)) {
    return NextResponse.json({ error: "A valid EVM wallet address is required." }, { status: 400 })
  }

  const endpoint = SODEX_ENDPOINTS[env]

  try {
    const [stateResult, ordersResult] = await Promise.allSettled([
      fetchJson(`${endpoint}/accounts/${address}/state`),
      fetchJson(`${endpoint}/accounts/${address}/orders`),
    ])

    return NextResponse.json(
      {
        environment: env,
        source: "SoDEX",
        state: stateResult.status === "fulfilled" ? unwrap(stateResult.value) : null,
        openOrders: ordersResult.status === "fulfilled" ? unwrap(ordersResult.value) : null,
        errors: [stateResult, ordersResult]
          .filter((result): result is PromiseRejectedResult => result.status === "rejected")
          .map((result) => (result.reason instanceof Error ? result.reason.message : "SoDEX account request failed")),
      },
      {
        headers: {
          "Cache-Control": "no-store",
        },
      },
    )
  } catch (error) {
    return NextResponse.json(
      {
        error: error instanceof Error ? error.message : "Unable to read SoDEX account state.",
      },
      { status: 502 },
    )
  }
}

async function fetchJson(url: string) {
  const response = await fetch(url, {
    headers: {
      Accept: "application/json",
    },
    cache: "no-store",
    signal: AbortSignal.timeout(10_000),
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
