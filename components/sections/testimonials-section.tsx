"use client"

import { motion } from "motion/react"
import { Database, FileCheck2, LineChart, ShieldCheck } from "lucide-react"

const evidence = [
  {
    icon: Database,
    title: "Live Source Coverage",
    body: "SoDEX spot, SoDEX perps, SoSoValue snapshots, hot news, ETF flow, SSI indexes, and Macro events are tracked as separate source states.",
  },
  {
    icon: LineChart,
    title: "Transparent Risk Model",
    body: "The dashboard exposes movement, liquidity, sector, ETF, sentiment, SSI stress, Macro, and hedge-coverage weights.",
  },
  {
    icon: FileCheck2,
    title: "Validation View",
    body: "Stress scenarios show estimated unprotected versus protected drawdown without presenting simulated values as real fills.",
  },
  {
    icon: ShieldCheck,
    title: "Proof Records",
    body: "Every wallet-approved plan is stored locally with its EIP-712 plan hash and optional ValueChain proof transaction.",
  },
]

const rails = ["SoSoValue", "SoSoValue Indexes", "SoSoValue Macro", "SoDEX Spot", "SoDEX Perps", "ValueChain", "EIP-712"]

export function TestimonialsSection() {
  return (
    <section id="signals" className="bg-zinc-900/30 px-6 py-24">
      <div className="mx-auto max-w-6xl">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6 }}
          viewport={{ once: true }}
          className="mx-auto mb-12 max-w-2xl text-center"
        >
          <p className="mb-4 text-sm font-medium uppercase tracking-wide text-zinc-500">Wave 3 Evidence</p>
          <h2 className="font-display text-4xl font-bold tracking-tight text-zinc-100 md:text-5xl">
            Built around verifiable protection signals
          </h2>
          <p className="mt-4 text-lg leading-8 text-zinc-500">
            ShieldX keeps source health, model weights, validation scenarios, and proof records visible.
          </p>
        </motion.div>

        <div className="grid gap-3 md:grid-cols-2">
          {evidence.map((item, index) => (
            <motion.div
              key={item.title}
              initial={{ opacity: 0, y: 16 }}
              whileInView={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.4, delay: index * 0.05 }}
              viewport={{ once: true }}
              className="rounded-xl border border-zinc-800/60 bg-zinc-950/50 p-6"
            >
              <div className="mb-5 flex h-11 w-11 items-center justify-center rounded-lg border border-zinc-800 bg-zinc-900">
                <item.icon className="h-5 w-5 text-zinc-300" />
              </div>
              <h3 className="font-heading text-xl font-semibold text-zinc-100">{item.title}</h3>
              <p className="mt-3 text-sm leading-6 text-zinc-500">{item.body}</p>
            </motion.div>
          ))}
        </div>

        <div className="mt-14 border-t border-zinc-800/50 pt-10">
          <p className="mb-6 text-center text-sm text-zinc-500">Integrated rails</p>
          <div className="flex flex-wrap justify-center gap-2">
            {rails.map((rail) => (
              <span key={rail} className="rounded-full border border-zinc-800 bg-zinc-950 px-4 py-2 text-sm text-zinc-400">
                {rail}
              </span>
            ))}
          </div>
        </div>
      </div>
    </section>
  )
}
