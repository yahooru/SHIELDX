import fs from "node:fs"
import solc from "solc"

const contractPath = "contracts/ShieldXProtectionRegistry.sol"
const source = fs.readFileSync(contractPath, "utf8")

const input = {
  language: "Solidity",
  sources: {
    [contractPath]: {
      content: source,
    },
  },
  settings: {
    outputSelection: {
      "*": {
        "*": ["abi", "evm.bytecode.object"],
      },
    },
  },
}

const output = JSON.parse(solc.compile(JSON.stringify(input)))
const errors = output.errors?.filter((error) => error.severity === "error") ?? []

if (errors.length > 0) {
  for (const error of errors) {
    console.error(error.formattedMessage)
  }

  process.exit(1)
}

console.log("ShieldXProtectionRegistry compiled successfully.")
