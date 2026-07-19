import type React from "react"
import type { Metadata } from "next"
import { Analytics } from "@vercel/analytics/next"
import { LenisProvider } from "@/components/providers/lenis-provider"
import "./globals.css"

const isVercelDeployment = process.env.VERCEL === "1"

export const metadata: Metadata = {
  title: "ShieldX | Signed Portfolio Protection Intents",
  description:
    "Non-custodial crypto protection intents powered by SoSoValue market intelligence, SoDEX order review, and ValueChain wallet proofs.",
  generator: "ShieldX",
  icons: {
    icon: "/favicon.svg",
    shortcut: "/favicon.svg",
    apple: "/favicon.svg",
  },
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    <html lang="en" className="dark">
      <body className="font-sans antialiased bg-zinc-950 text-zinc-100">
        <LenisProvider>{children}</LenisProvider>
        {isVercelDeployment ? <Analytics /> : null}
      </body>
    </html>
  )
}
