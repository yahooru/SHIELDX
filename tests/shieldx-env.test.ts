import { describe, expect, it } from "vitest"
import { buildAccountAccessMessage, parseAccountAccessMessage, parseShieldXEnvironment } from "../lib/shieldx-env"

describe("ShieldX environment helpers", () => {
  it("accepts only supported environments", () => {
    expect(parseShieldXEnvironment(null)).toBe("mainnet")
    expect(parseShieldXEnvironment("mainnet")).toBe("mainnet")
    expect(parseShieldXEnvironment("testnet")).toBe("testnet")
    expect(parseShieldXEnvironment("staging")).toBeNull()
  })

  it("round-trips scoped account access messages", () => {
    const message = buildAccountAccessMessage({
      address: "0x0000000000000000000000000000000000000001",
      environment: "testnet",
      issuedAt: "2026-07-19T00:00:00.000Z",
    })

    expect(parseAccountAccessMessage(message)).toEqual({
      address: "0x0000000000000000000000000000000000000001",
      environment: "testnet",
      issuedAt: "2026-07-19T00:00:00.000Z",
    })
  })
})
