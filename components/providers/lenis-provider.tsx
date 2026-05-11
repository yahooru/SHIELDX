"use client"

import { ReactLenis } from "@studio-freight/react-lenis"
import type React from "react"
import type { ReactNode } from "react"

interface LenisProviderProps {
  children: ReactNode
}

const SmoothScroll = ReactLenis as unknown as (props: {
  children: ReactNode
  root?: boolean
  options?: Record<string, unknown>
}) => React.ReactElement

export function LenisProvider({ children }: LenisProviderProps) {
  return (
    <SmoothScroll root options={{ lerp: 0.1, duration: 1.5, smoothWheel: true }}>
      {children}
    </SmoothScroll>
  )
}
