"use client"

import Link from "next/link"
import { LiquidCtaButton } from "@/components/buttons/liquid-cta-button"
import { Sparkles, ArrowRight } from "lucide-react"

export function HeroSection() {
  return (
    <section className="relative flex min-h-screen flex-col items-center justify-center overflow-x-clip px-4 pb-20 pt-24 sm:px-6">
      {/* Background gradient overlay */}
      <div className="absolute inset-0 bg-gradient-to-b from-zinc-900/50 via-transparent to-transparent" />

      {/* Content */}
      <div className="relative z-10 mx-auto w-full max-w-3xl text-center">
        {/* Badge - customize your announcement */}
        <div className="mb-8 inline-flex max-w-full items-center gap-2 rounded-full border border-zinc-800 bg-zinc-900/80 px-4 py-2">
          <Sparkles className="w-4 h-4 text-zinc-400" />
          <span className="truncate text-sm text-zinc-400">SoSoValue intelligence + SoDEX execution</span>
        </div>

        {/* Headline - customize your value proposition */}
        <h1 className="font-display mb-6 text-4xl font-bold leading-[0.98] tracking-tight [overflow-wrap:anywhere] sm:text-5xl md:text-7xl">
          <span className="text-zinc-100 block">One click.</span>
          <span className="bg-gradient-to-r from-zinc-500 via-zinc-300 to-zinc-500 bg-clip-text text-transparent">
            Total protection.
          </span>
        </h1>

        {/* Subheadline - describe your product */}
        <p className="mx-auto mb-10 max-w-2xl text-base leading-7 text-zinc-500 text-balance sm:text-lg md:text-xl">
          ShieldX watches market risk, scores wallet exposure, and prepares hedge, stop-loss, and stablecoin safety
          actions before volatility can erase your gains.
        </p>

        {/* CTAs */}
        <div className="flex flex-col sm:flex-row items-center justify-center gap-4">
          <Link href="/dashboard">
            <LiquidCtaButton>Protect My Portfolio</LiquidCtaButton>
          </Link>
          <Link
            href="#features"
            className="group flex items-center gap-2 px-6 py-3 text-sm font-medium text-zinc-400 hover:text-zinc-100 transition-colors"
          >
            <span>See how protection works</span>
            <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform duration-300" />
          </Link>
        </div>

        <div className="mt-16 flex flex-wrap items-center justify-center gap-2">
          {["SoSoValue", "SSI", "SoDEX", "ValueChain"].map((rail) => (
            <span key={rail} className="rounded-full border border-zinc-800 bg-zinc-950/70 px-4 py-2 text-sm text-zinc-500">
              {rail}
            </span>
          ))}
        </div>
      </div>
    </section>
  )
}
