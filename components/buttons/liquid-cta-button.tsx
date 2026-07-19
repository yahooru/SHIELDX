"use client"

import type React from "react"

import { ArrowRight } from "lucide-react"
import { LiquidMetalBorder } from "@/components/ui/liquid-metal-border"
import { cn } from "@/lib/utils"

interface LiquidCtaButtonProps {
  children: React.ReactNode
  className?: string
  disabled?: boolean
  onClick?: () => void
  theme?: "light" | "dark"
  type?: "button" | "submit" | "reset"
}

export function LiquidCtaButton({ children, className, disabled = false, onClick, theme = "dark", type = "button" }: LiquidCtaButtonProps) {
  const isLight = theme === "light"

  return (
    <button
      type={type}
      disabled={disabled}
      onClick={onClick}
      className={cn("group transition-opacity duration-200 active:opacity-85 disabled:pointer-events-none disabled:opacity-50", className)}
    >
      <div className={cn("rounded-full", isLight && "shadow-[0_8px_20px_rgba(0,0,0,0.25)]")}>
        <LiquidMetalBorder borderRadius={9999} borderWidth={2} theme={theme} opacity={1} speed={1.2} scale={3}>
          <div
            className={cn(
              "flex items-center gap-2 px-6 py-3 rounded-full",
              isLight
                ? "bg-gradient-to-b from-zinc-100 via-zinc-200 to-zinc-300"
                : "bg-gradient-to-b from-zinc-800 to-zinc-900",
            )}
          >
            <span className={cn("text-sm font-medium transition-colors", isLight ? "text-zinc-600" : "text-zinc-200")}>
              {children}
            </span>
            <ArrowRight
              className={cn(
                "w-5 h-5 transition-transform duration-300 group-hover:translate-x-1",
                isLight ? "text-zinc-600" : "text-zinc-200",
              )}
            />
          </div>
        </LiquidMetalBorder>
      </div>
    </button>
  )
}
