"use client"

import Link from "next/link"

const navLinks = [
  { href: "/#features", label: "Features" },
  { href: "/#signals", label: "Signals" },
  { href: "/#flow", label: "Flow" },
]

export function Navbar() {
  return (
    <header className="fixed left-0 right-0 top-0 z-40 px-3 py-3 sm:px-4">
      <nav className="mx-auto flex h-12 w-full max-w-5xl items-center justify-between gap-3 rounded-xl border border-zinc-800/50 bg-zinc-900/80 px-3 backdrop-blur-md sm:px-5">
        <Link href="/" className="font-display shrink-0 text-lg font-semibold text-zinc-100">
          ShieldX
        </Link>
        <div className="hidden items-center gap-1 md:flex">
          {navLinks.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              className="rounded-lg px-4 py-1.5 text-sm text-zinc-400 transition-colors hover:text-zinc-100"
            >
              {link.label}
            </Link>
          ))}
        </div>
        <div className="flex shrink-0 items-center gap-1">
          <Link
            href="/dashboard"
            className="rounded-lg bg-zinc-100 px-3 py-1.5 text-sm font-medium text-zinc-900 transition-colors hover:bg-zinc-200 sm:px-4"
          >
            <span className="hidden sm:inline">Launch App</span>
            <span className="sm:hidden">App</span>
          </Link>
        </div>
      </nav>
    </header>
  )
}
