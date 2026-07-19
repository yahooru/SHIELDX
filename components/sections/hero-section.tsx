"use client"

import Link from "next/link"
import { ArrowRight, ShieldCheck } from "lucide-react"

export function HeroSection() {
  return (
    <section className="relative flex min-h-[78svh] flex-col justify-center overflow-x-clip px-4 pb-20 pt-28 sm:px-6">
      <div className="absolute inset-0 bg-[linear-gradient(to_bottom,rgba(24,24,27,0.48),transparent_45%,rgba(24,24,27,0.24))]" />
      <div className="absolute inset-x-0 bottom-0 h-28 border-y border-zinc-800/60 bg-[linear-gradient(90deg,rgba(63,63,70,0.16)_1px,transparent_1px),linear-gradient(0deg,rgba(63,63,70,0.12)_1px,transparent_1px)] bg-[size:56px_56px]" />

      <div className="relative z-10 mx-auto w-full max-w-5xl">
        <div className="mb-8 inline-flex max-w-full items-center gap-2 rounded-full border border-zinc-800 bg-zinc-900/80 px-4 py-2">
          <ShieldCheck className="h-4 w-4 text-emerald-300" />
          <span className="truncate text-sm text-zinc-400">SoSoValue intelligence + SoDEX intent workflow</span>
        </div>

        <h1 className="font-display mb-6 max-w-4xl text-4xl font-bold leading-[1.02] tracking-tight text-zinc-100 [overflow-wrap:anywhere] sm:text-5xl md:text-7xl">
          ShieldX Protection Console
        </h1>

        <p className="mb-10 max-w-2xl text-base leading-7 text-zinc-500 text-balance sm:text-lg md:text-xl">
          Review live market risk, prepare SoDEX stop and hedge intents, sign the plan with your wallet, and anchor a
          ValueChain proof without handing custody to the app.
        </p>

        <div className="flex flex-col items-stretch gap-4 sm:flex-row sm:items-center">
          <Link
            href="/dashboard"
            className="inline-flex min-h-12 items-center justify-center gap-2 rounded-full border border-zinc-700 bg-zinc-100 px-6 py-3 text-sm font-semibold text-zinc-950 transition-colors hover:bg-zinc-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-400"
          >
            Open Protection Console
            <ArrowRight className="h-4 w-4" />
          </Link>
          <Link
            href="#features"
            className="group inline-flex min-h-12 items-center justify-center gap-2 rounded-full border border-zinc-800 px-6 py-3 text-sm font-medium text-zinc-400 transition-colors hover:border-zinc-700 hover:text-zinc-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-400"
          >
            <span>See how protection works</span>
            <ArrowRight className="h-4 w-4 transition-transform duration-300 group-hover:translate-x-1" />
          </Link>
        </div>

        <div className="mt-14 flex flex-wrap items-center gap-2">
          {["SoSoValue", "SSI", "Macro", "SoDEX", "ValueChain"].map((rail) => (
            <span key={rail} className="rounded-full border border-zinc-800 bg-zinc-950/70 px-4 py-2 text-sm text-zinc-500">
              {rail}
            </span>
          ))}
        </div>
      </div>
    </section>
  )
}
