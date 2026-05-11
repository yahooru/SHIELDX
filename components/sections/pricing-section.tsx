import { Check } from "lucide-react"
import Link from "next/link"

const plans = [
  {
    name: "Wave 1",
    description: "Production-ready hackathon MVP",
    price: "Live",
    period: "now",
    features: ["Wallet connect", "Risk score", "Protection modes", "SoSoValue market data", "SoDEX order intents"],
    cta: "Open Dashboard",
    highlighted: false,
  },
  {
    name: "Wave 2",
    description: "Automated protection expansion",
    price: "Next",
    period: "wave",
    features: [
      "Signed SoDEX execution adapter",
      "Telegram and email alerts",
      "Trailing-profit locks",
      "Multi-wallet imports",
      "Strategy backtesting",
      "Insurance-style vaults",
      "Governed risk presets",
    ],
    cta: "View Roadmap",
    highlighted: true,
  },
  {
    name: "Wave 3",
    description: "Institutional-grade protection network",
    price: "Scale",
    period: "",
    features: [
      "DAO treasury mode",
      "Copy hedge strategies",
      "Mobile app",
      "Advanced AI recommendations",
      "Cross-chain protection",
      "Keeper automation",
      "Public strategy marketplace",
    ],
    cta: "Read Plan",
    highlighted: false,
  },
]

export function PricingSection() {
  return (
    <section id="roadmap" className="px-6 py-24">
      <div className="max-w-5xl mx-auto">
        {/* Section Header */}
        <div className="text-center mb-16">
          <p className="text-sm font-medium text-zinc-500 uppercase tracking-wider mb-4">Roadmap</p>
          <h2 className="font-display text-4xl md:text-5xl font-bold text-zinc-100 mb-4">
            Three waves, one protection product
          </h2>
          <p className="text-zinc-500 max-w-xl mx-auto text-balance text-lg">
            Wave 1 is the working ShieldX app. Wave 2 and 3 deepen automation, alerts, and treasury-grade protection.
          </p>
        </div>

        {/* Pricing Grid */}
        <div className="grid md:grid-cols-3 gap-6">
          {plans.map((plan) => (
            <div
              key={plan.name}
              className={`p-8 rounded-2xl border flex flex-col h-full ${
                plan.highlighted ? "bg-zinc-100 border-zinc-100" : "bg-zinc-900/50 border-zinc-800/50"
              }`}
            >
              {/* Plan Header */}
              <div className="mb-6">
                <h3
                  className={`font-heading text-xl font-semibold mb-2 ${
                    plan.highlighted ? "text-zinc-900" : "text-zinc-100"
                  }`}
                >
                  {plan.name}
                </h3>
                <p className={`text-sm ${plan.highlighted ? "text-zinc-600" : "text-zinc-500"}`}>{plan.description}</p>
              </div>

              {/* Price */}
              <div className="mb-6">
                <span
                  className={`font-display text-4xl font-bold ${plan.highlighted ? "text-zinc-900" : "text-zinc-100"}`}
                >
                  {plan.price}
                </span>
                <span className={`text-sm ${plan.highlighted ? "text-zinc-600" : "text-zinc-500"}`}>{plan.period}</span>
              </div>

              {/* Features */}
              <ul className="space-y-3 mb-8 flex-1">
                {plan.features.map((feature) => (
                  <li key={feature} className="flex items-start gap-3">
                    <Check className={`w-5 h-5 shrink-0 ${plan.highlighted ? "text-zinc-900" : "text-zinc-400"}`} />
                    <span className={`text-sm ${plan.highlighted ? "text-zinc-700" : "text-zinc-400"}`}>{feature}</span>
                  </li>
                ))}
              </ul>

              {/* CTA */}
              <Link
                href={plan.name === "Wave 1" ? "/dashboard" : "#roadmap"}
                className={`block w-full py-3 px-6 text-center rounded-full font-medium text-sm transition-colors mt-auto ${
                  plan.highlighted
                    ? "bg-zinc-900 text-zinc-100 hover:bg-zinc-800"
                    : "bg-zinc-800 text-zinc-100 hover:bg-zinc-700"
                }`}
              >
                {plan.cta}
              </Link>
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}
