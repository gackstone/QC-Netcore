"use client"

import { useEffect, useState, useCallback } from "react"
import { createClient } from "@/lib/supabase/client"
import { useAuth } from "@/hooks/use-auth"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Card } from "@/components/ui/card"
import { cn } from "@/lib/utils"
import toast from "react-hot-toast"
import { resolveClientErrorMessage } from "@/lib/user-messages"
import {
  Smartphone,
  Building2,
  Store,
  Plus,
  CheckCircle2,
  XCircle,
  AlertCircle,
  Star,
  Trash2,
  CreditCard,
  RefreshCcw,
} from "lucide-react"
import { ConnectChannelDialog } from "@/components/payments/connect-channel-dialog"
import { PayheroConnectionCard } from "@/components/payments/payhero-connection-card"
import { WalletCard } from "@/components/payments/wallet-card"
import { FeeScheduleCard } from "@/components/payments/fee-schedule-card"
import { TransactionsCard } from "@/components/payments/transactions-card"
import type { PaymentChannel } from "@/types"

const CHANNEL_TYPE_CONFIG = {
  till: { label: "M-Pesa Till", icon: Smartphone, color: "text-green-600" },
  paybill: { label: "M-Pesa PayBill", icon: CreditCard, color: "text-blue-600" },
  bank: { label: "Bank", icon: Building2, color: "text-purple-600" },
} as const

const STATUS_CONFIG = {
  connected: { label: "Connected", color: "bg-green-100 text-green-700", icon: CheckCircle2 },
  pending: { label: "Pending", color: "bg-yellow-100 text-yellow-700", icon: AlertCircle },
  disconnected: { label: "Disconnected", color: "bg-gray-100 text-gray-500", icon: XCircle },
  error: { label: "Error", color: "bg-red-100 text-red-700", icon: XCircle },
} as const

export default function PaymentsSettingsPage() {
  const { company } = useAuth()
  const [channels, setChannels] = useState<PaymentChannel[]>([])
  const [loading, setLoading] = useState(true)
  const [connectDialogOpen, setConnectDialogOpen] = useState(false)
  const [actionLoading, setActionLoading] = useState<string | null>(null)
  const [importing, setImporting] = useState(false)

  const fetchChannels = useCallback(async () => {
    if (!company) return
    const supabase = createClient()

    const { data, error } = await supabase
      .from("payment_channels")
      .select("*")
      .eq("company_id", company.id)
      .neq("status", "disconnected")
      .order("is_default", { ascending: false })
      .order("created_at", { ascending: false })

    if (!error) {
      setChannels((data as PaymentChannel[]) ?? [])
    }
    setLoading(false)
  }, [company])

  useEffect(() => {
    fetchChannels()
  }, [fetchChannels])

  async function handleSetDefault(channelId: string) {
    setActionLoading(channelId)
    try {
      const res = await fetch("/api/payment-channels", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: channelId, is_default: true }),
      })

      if (!res.ok) {
        const data = await res.json()
        throw new Error(data.error || "Failed to set default")
      }

      toast.success("Default payment channel updated")
      fetchChannels()
    } catch (error) {
      toast.error(resolveClientErrorMessage(error, "UNEXPECTED_ERROR"))
    } finally {
      setActionLoading(null)
    }
  }

  async function handleDisconnect(channelId: string) {
    setActionLoading(channelId)
    try {
      const res = await fetch(`/api/payment-channels?id=${channelId}`, {
        method: "DELETE",
      })

      if (!res.ok) {
        const data = await res.json()
        throw new Error(data.error || "Failed to disconnect")
      }

      toast.success("Payment channel disconnected")
      fetchChannels()
    } catch (error) {
      toast.error(resolveClientErrorMessage(error, "UNEXPECTED_ERROR"))
    } finally {
      setActionLoading(null)
    }
  }

  async function handleImportChannels() {
    setImporting(true)
    try {
      const res = await fetch("/api/payment-channels/import", { method: "POST" })
      const data = await res.json()

      if (!res.ok) {
        throw new Error(data.error || "Failed to import channels")
      }

      const parts: string[] = []
      if (data.imported) parts.push(`${data.imported} imported`)
      if (data.reconnected) parts.push(`${data.reconnected} reconnected`)
      toast.success(parts.length ? `Channels synced — ${parts.join(", ")}` : data.message || "Channels already up to date")
      fetchChannels()
    } catch (error) {
      toast.error(resolveClientErrorMessage(error, "UNEXPECTED_ERROR"))
    } finally {
      setImporting(false)
    }
  }

  const maskValue = (value: string | null): string => {
    if (!value) return ""
    if (value.length <= 4) return value
    return `****${value.slice(-4)}`
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Payment Settings</h1>
        <p className="text-muted-foreground mt-1">
          Configure your M-Pesa and payment channels to accept payments
        </p>
      </div>

      <PayheroConnectionCard />

      <WalletCard />

      <Card className="p-6">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
          <div>
            <h2 className="text-lg font-semibold flex items-center gap-2">
              <Smartphone className="h-5 w-5 text-green-600" />
              M-Pesa / PayHero
            </h2>
            <p className="text-sm text-muted-foreground mt-1">
              Connect your M-Pesa Till, PayBill or supported bank payment channel to receive payments directly through Quantum POS.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Button variant="outline" onClick={handleImportChannels} disabled={importing}>
              <RefreshCcw className={cn("h-4 w-4 mr-2", importing && "animate-spin")} />
              {importing ? "Syncing..." : "Import from PayHero"}
            </Button>
            <Button onClick={() => setConnectDialogOpen(true)}>
              <Plus className="h-4 w-4 mr-2" />
              Connect Payment Channel
            </Button>
          </div>
        </div>

        {loading ? (
          <div className="space-y-3">
            {[1, 2].map((i) => (
              <div key={i} className="h-24 rounded-xl border bg-card animate-pulse" />
            ))}
          </div>
        ) : channels.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-12 text-muted-foreground">
            <Store className="h-12 w-12 mb-3 opacity-30" />
            <p className="text-sm font-medium">No payment channels configured</p>
            <p className="text-xs mt-1">Connect a payment channel to start accepting M-Pesa payments</p>
          </div>
        ) : (
          <div className="space-y-3">
            {channels.map((channel) => {
              const typeConfig = CHANNEL_TYPE_CONFIG[channel.channel_type]
              const statusConfig = STATUS_CONFIG[channel.status]
              const TypeIcon = typeConfig.icon
              const StatusIcon = statusConfig.icon

              return (
                <div
                  key={channel.id}
                  className={cn(
                    "flex items-center gap-4 rounded-xl border p-4 transition-all",
                    channel.is_default && "border-primary/50 bg-primary/5"
                  )}
                >
                  <div className={cn("h-10 w-10 rounded-lg flex items-center justify-center bg-muted", typeConfig.color)}>
                    <TypeIcon className="h-5 w-5" />
                  </div>

                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <p className="font-medium">{channel.display_name}</p>
                      {channel.is_default && (
                        <Badge className="text-[10px] gap-0.5 bg-secondary text-secondary-foreground">
                          <Star className="h-3 w-3 fill-current" />
                          Default
                        </Badge>
                      )}
                    </div>
                    <div className="flex items-center gap-3 mt-1 text-sm text-muted-foreground">
                      <span>{typeConfig.label}</span>
                      {channel.till_number && (
                        <span>Till: {maskValue(channel.till_number)}</span>
                      )}
                      {channel.paybill_number && (
                        <span>PayBill: {maskValue(channel.paybill_number)}</span>
                      )}
                    </div>
                  </div>

                  <Badge className={cn("gap-1", statusConfig.color)}>
                    <StatusIcon className="h-3 w-3" />
                    {statusConfig.label}
                  </Badge>

                  <div className="flex items-center gap-2">
                    {!channel.is_default && channel.status === "connected" && (
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => handleSetDefault(channel.id)}
                        disabled={actionLoading === channel.id}
                      >
                        Set as Default
                      </Button>
                    )}
                    {channel.status === "connected" && (
                      <Button
                        variant="ghost"
                        size="sm"
                        className="text-destructive hover:text-destructive"
                        onClick={() => handleDisconnect(channel.id)}
                        disabled={actionLoading === channel.id}
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    )}
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </Card>

      <FeeScheduleCard />

      <TransactionsCard />

      <Card className="p-6">
        <h2 className="text-lg font-semibold mb-2">How It Works</h2>
        <div className="grid gap-4 md:grid-cols-3">
          <div className="space-y-2">
            <div className="h-8 w-8 rounded-lg bg-green-100 text-green-600 flex items-center justify-center">
              <span className="text-sm font-bold">1</span>
            </div>
            <h3 className="text-sm font-medium">Connect Your Channel</h3>
            <p className="text-xs text-muted-foreground">
              Register your M-Pesa Till, PayBill, or bank channel with Quantum POS through PayHero.
            </p>
          </div>
          <div className="space-y-2">
            <div className="h-8 w-8 rounded-lg bg-blue-100 text-blue-600 flex items-center justify-center">
              <span className="text-sm font-bold">2</span>
            </div>
            <h3 className="text-sm font-medium">Accept Payments</h3>
            <p className="text-xs text-muted-foreground">
              When a customer pays via M-Pesa, the payment goes directly to your connected channel.
            </p>
          </div>
          <div className="space-y-2">
            <div className="h-8 w-8 rounded-lg bg-purple-100 text-purple-600 flex items-center justify-center">
              <span className="text-sm font-bold">3</span>
            </div>
            <h3 className="text-sm font-medium">Auto-Reconciliation</h3>
            <p className="text-xs text-muted-foreground">
              Payments are automatically matched to your sales and M-Pesa receipts are recorded.
            </p>
          </div>
        </div>
      </Card>

      <ConnectChannelDialog
        open={connectDialogOpen}
        onOpenChange={setConnectDialogOpen}
        onSuccess={fetchChannels}
      />
    </div>
  )
}
