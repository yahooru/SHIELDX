"use client"

import Link from "next/link"
import { motion } from "framer-motion"
import {
  ArrowRight,
  BarChart3,
  CalendarClock,
  Database,
  FileSignature,
  Layers,
  ShieldCheck,
  Wallet,
} from "lucide-react"
import { Card, CardContent } from "@/components/ui/card"

const workflowSteps = [
  {
    title: "Load live sources",
    body: "Server routes request SoDEX markets and SoSoValue intelligence, then expose every source state to the UI.",
    icon: Database,
  },
  {
    title: "Model exposure",
    body: "Wallet balances are read only after a scoped account-access signature, and market preview stays available without a wallet.",
    icon: Wallet,
  },
  {
    title: "Sign intent",
    body: "The app prepares stop, hedge, and stable-rotation instructions, then signs an EIP-712 protection intent.",
    icon: FileSignature,
  },
  {
    title: "Anchor proof",
    body: "ValueChain records the signed plan hash for auditability without transferring custody or placing hidden trades.",
    icon: ShieldCheck,
  },
]

const liveSources = [
  "SoDEX Spot",
  "SoDEX Perps",
  "SoSoValue Market",
  "SoSoValue SSI",
  "SoSoValue Macro",
  "ValueChain Proof",
]

export function FeaturesSection() {
  return (
    <section id="features" className="px-6 py-24">
      <div className="mx-auto max-w-5xl">
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.35 }}
          className="mb-12 max-w-2xl"
        >
          <p className="mb-4 text-sm font-medium uppercase tracking-wider text-zinc-500">Features</p>
          <h2 className="font-display mb-4 text-3xl font-bold text-zinc-100 md:text-4xl">
            A protection workflow that stays explicit
          </h2>
          <p className="text-balance text-zinc-500">
            ShieldX separates live data, wallet consent, signed intent, and proof anchoring so users can see exactly
            where each decision comes from.
          </p>
        </motion.div>

        <div className="grid grid-cols-1 gap-3 md:grid-cols-5">
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.35, delay: 0.05 }}
            className="md:col-span-3"
          >
            <Card className="h-full overflow-hidden rounded-lg border-zinc-800/50 bg-zinc-900/50 transition-colors duration-200 hover:border-zinc-700/50">
              <CardContent className="p-6">
                <div className="mb-5 flex items-center gap-3">
                  <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-zinc-800">
                    <BarChart3 className="h-5 w-5 text-zinc-400" />
                  </div>
                  <p className="font-heading font-semibold text-zinc-100">Runtime Source Map</p>
                </div>
                <p className="mb-6 text-sm leading-6 text-zinc-500">
                  The dashboard reports source health directly from the API response instead of hiding degraded providers
                  behind fallback content.
                </p>
                <div className="grid gap-2 sm:grid-cols-2">
                  {liveSources.map((source) => (
                    <div key={source} className="flex items-center justify-between gap-3 rounded-lg border border-zinc-800 bg-zinc-950/70 p-3">
                      <span className="text-sm font-medium text-zinc-300">{source}</span>
                      <span className="rounded-full border border-zinc-800 px-2 py-1 text-xs text-zinc-500">runtime</span>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, y: 16 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.35, delay: 0.1 }}
            className="md:col-span-2"
          >
            <Card className="h-full rounded-lg border-zinc-800/50 bg-zinc-900/50 transition-colors duration-200 hover:border-zinc-700/50">
              <CardContent className="flex h-full flex-col p-6">
                <div className="mb-5 flex items-center gap-3">
                  <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-zinc-800">
                    <CalendarClock className="h-5 w-5 text-zinc-400" />
                  </div>
                  <p className="font-heading font-semibold text-zinc-100">Macro-Aware Risk</p>
                </div>
                <p className="text-sm leading-6 text-zinc-500">
                  SoSoValue macro events raise the risk buffer when available. If the provider is throttled or down, the
                  dashboard shows that state and blocks activation when required intelligence is missing.
                </p>
              </CardContent>
            </Card>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, y: 16 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.35, delay: 0.15 }}
            className="md:col-span-5"
          >
            <Card className="rounded-lg border-zinc-800/50 bg-zinc-900/50 transition-colors duration-200 hover:border-zinc-700/50">
              <CardContent className="p-6">
                <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex items-center gap-3">
                    <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-zinc-800">
                      <Layers className="h-5 w-5 text-zinc-400" />
                    </div>
                    <p className="font-heading font-semibold text-zinc-100">End-to-End Review Path</p>
                  </div>
                  <Link
                    href="/dashboard"
                    className="inline-flex items-center gap-1.5 text-sm text-zinc-500 transition-colors hover:text-zinc-300"
                  >
                    Open dashboard <ArrowRight className="h-4 w-4" />
                  </Link>
                </div>
                <div className="grid gap-3 md:grid-cols-4">
                  {workflowSteps.map((step, index) => (
                    <motion.div
                      key={step.title}
                      initial={{ opacity: 0, y: 12 }}
                      whileInView={{ opacity: 1, y: 0 }}
                      viewport={{ once: true }}
                      transition={{ duration: 0.3, delay: 0.1 + index * 0.04 }}
                      className="rounded-lg border border-zinc-800 bg-zinc-950/70 p-4"
                    >
                      <step.icon className="mb-4 h-5 w-5 text-zinc-400" />
                      <p className="font-heading font-semibold text-zinc-100">{step.title}</p>
                      <p className="mt-2 text-sm leading-6 text-zinc-500">{step.body}</p>
                    </motion.div>
                  ))}
                </div>
              </CardContent>
            </Card>
          </motion.div>
        </div>
      </div>
    </section>
  )
}
