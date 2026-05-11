import { Navbar } from "@/components/ui/navbar"
import { ShieldXDashboard } from "./shieldx-dashboard"

export default function DashboardPage() {
  return (
    <main className="min-h-screen bg-zinc-950">
      <Navbar />
      <ShieldXDashboard />
    </main>
  )
}
