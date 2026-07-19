const checkpoints = [
  { label: "Live source gating", description: "Activation waits for live SoDEX, SoSoValue, and SSI Index data." },
  { label: "Wallet-scoped account read", description: "Account data requires a fresh wallet signature before the proxy calls SoDEX." },
  { label: "Prepared order review", description: "Users see each stop, hedge, and stable-rotation instruction before signing." },
  { label: "Proof without custody", description: "ValueChain anchoring records the plan hash without moving user funds." },
]

export function ImpactSection() {
  return (
    <section className="bg-zinc-900/20 px-6 py-24">
      <div className="mx-auto max-w-5xl">
        <div className="mb-12 max-w-2xl">
          <p className="mb-4 text-sm font-medium uppercase tracking-wider text-zinc-500">Protection Model</p>
          <h2 className="font-display mb-4 text-3xl font-bold text-zinc-100 md:text-4xl">Built for sudden market moves</h2>
          <p className="text-balance text-zinc-500">
            ShieldX keeps the risk model inspectable from source health through signed proof, so degraded data and user
            approvals stay visible.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-4">
          {checkpoints.map((item) => (
            <div
              key={item.label}
              className="rounded-lg border border-zinc-800/50 bg-zinc-900/50 p-6 transition-colors duration-200 hover:border-zinc-700/50 hover:bg-zinc-900/80"
            >
              <p className="mb-2 font-heading font-semibold text-zinc-100">{item.label}</p>
              <p className="text-sm leading-6 text-zinc-500">{item.description}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}
