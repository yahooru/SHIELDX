export type ShieldXEnvironment = "mainnet" | "testnet"

export interface AccountAccessMessage {
  address: string
  environment: ShieldXEnvironment
  issuedAt: string
}

export function parseShieldXEnvironment(value: string | null | undefined): ShieldXEnvironment | null {
  if (!value) return "mainnet"
  if (value === "mainnet" || value === "testnet") return value
  return null
}

export function buildAccountAccessMessage({ address, environment, issuedAt }: AccountAccessMessage) {
  return [
    "ShieldX account access",
    `Address: ${address}`,
    `Environment: ${environment}`,
    `Issued At: ${issuedAt}`,
  ].join("\n")
}

export function parseAccountAccessMessage(message: string): AccountAccessMessage | null {
  const lines = message.split("\n")
  if (lines[0] !== "ShieldX account access") return null

  const address = readMessageLine(lines, "Address")
  const environment = parseShieldXEnvironment(readMessageLine(lines, "Environment"))
  const issuedAt = readMessageLine(lines, "Issued At")

  if (!address || !environment || !issuedAt) return null
  return { address, environment, issuedAt }
}

function readMessageLine(lines: string[], label: string) {
  const prefix = `${label}: `
  return lines.find((line) => line.startsWith(prefix))?.slice(prefix.length).trim() ?? ""
}
