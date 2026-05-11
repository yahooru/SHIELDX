import { ArrowRight, BarChart3, KeyRound, Radio, ShieldCheck } from "lucide-react"
import Link from "next/link"

const protectionFlow = [
  {
    icon: Radio,
    title: "Live Data",
    description: "ShieldX reads SoDEX markets and SoSoValue intelligence before showing a risk model.",
    detail: "Live sources only",
  },
  {
    icon: KeyRound,
    title: "Wallet Control",
    description: "The user connects an EVM wallet, switches to ValueChain, and keeps custody throughout.",
    detail: "Non-custodial by design",
  },
  {
    icon: BarChart3,
    title: "Risk Plan",
    description: "The dashboard converts volatility, liquidity, ETF flow, and sentiment into protection actions.",
    detail: "Light, balanced, maximum",
  },
  {
    icon: ShieldCheck,
    title: "On-Chain Proof",
    description: "The signed plan can be anchored through the registry contract or a zero-value proof transaction.",
    detail: "ValueChain verifiable",
  },
]

export function PricingSection() {
  return (
    <section id="flow" className="px-6 py-24">
      <div className="mx-auto max-w-5xl">
        <div className="mb-12 max-w-3xl">
          <p className="mb-4 text-sm font-medium uppercase tracking-wider text-zinc-500">Live Protection Flow</p>
          <h2 className="font-display text-4xl font-bold text-zinc-100 md:text-5xl">Built around one real wallet action</h2>
          <p className="mt-4 text-lg leading-8 text-zinc-500">
            ShieldX keeps the product focused: load live markets, connect a wallet, sign the protection intent, and
            anchor proof on ValueChain.
          </p>
        </div>

        <div className="grid gap-3 md:grid-cols-2">
          {protectionFlow.map((item, index) => (
            <div
              key={item.title}
              className="group rounded-2xl border border-zinc-800/70 bg-zinc-900/50 p-6 transition-colors hover:border-zinc-700/80"
            >
              <div className="mb-6 flex items-start justify-between gap-4">
                <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-zinc-800 bg-zinc-950">
                  <item.icon className="h-5 w-5 text-zinc-300" />
                </div>
                <span className="font-mono text-xs text-zinc-600">0{index + 1}</span>
              </div>
              <h3 className="font-heading text-xl font-semibold text-zinc-100">{item.title}</h3>
              <p className="mt-3 min-h-20 text-sm leading-6 text-zinc-500">{item.description}</p>
              <div className="mt-5 rounded-xl border border-zinc-800 bg-zinc-950/70 px-3 py-2 text-xs font-medium text-zinc-400">
                {item.detail}
              </div>
            </div>
          ))}
        </div>

        <div className="mt-6 flex flex-col items-start justify-between gap-4 rounded-2xl border border-zinc-800/70 bg-zinc-900/50 p-6 md:flex-row md:items-center">
          <div>
            <p className="font-heading text-lg font-semibold text-zinc-100">Ready to run the flow?</p>
            <p className="mt-1 text-sm text-zinc-500">Open the dashboard and refresh live market data before signing.</p>
          </div>
          <Link
            href="/dashboard"
            className="inline-flex items-center justify-center gap-2 rounded-full bg-zinc-100 px-5 py-3 text-sm font-medium text-zinc-950 transition-colors hover:bg-white"
          >
            Open Dashboard
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </div>
    </section>
  )
}
