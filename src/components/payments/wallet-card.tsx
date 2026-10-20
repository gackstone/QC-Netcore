"use client"

import { useState, useEffect, useCallback, useRef } from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Card } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog"
import {
  Wallet,
  RefreshCw,
  Loader2,
  ArrowUpFromLine,
  AlertTriangle,
  CheckCircle2,
  XCircle,
  Clock,
} from "lucide-react"
import { formatCurrency } from "@/lib/utils"
import { useAuth } from "@/hooks/use-auth"

interface WalletState {
  account_id: string | null
  currency: string
  balance: number | null
  low_balance: boolean
  low_balance_threshold: number
  refreshed_at: string
}

interface TopupRow {
  id: string
  amount: number
  phone_number: string
  reference: string
  status: "pending" | "completed" | "failed" | "expired"
  result_description: string | null
  completed_at: string | null
  failed_at: string | null
  created_at: string
}

type TopupStep = "form" | "processing" | "success" | "failed"

const TOPUP_STATUS_CONFIG = {
  pending: { label: "Pending", className: "bg-yellow-100 text-yellow-700" },
  completed: { label: "Confirmed", className: "bg-green-100 text-green-700" },
  failed: { label: "Failed", className: "bg-red-100 text-red-700" },
  expired: { label: "Expired", className: "bg-muted text-muted-foreground" },
} as const

export function WalletCard() {
  const { user } = useAuth()
  const canManage = user?.role === "owner" || user?.role === "admin"

  const [wallet, setWallet] = useState<WalletState | null>(null)
  const [walletLoading, setWalletLoading] = useState(true)
  const [walletError, setWalletError] = useState<string | null>(null)
  const [refreshing, setRefreshing] = useState(false)

  const [history, setHistory] = useState<TopupRow[]>([])
  const [historyLoading, setHistoryLoading] = useState(true)

  const [topupOpen, setTopupOpen] = useState(false)
  const [topupStep, setTopupStep] = useState<TopupStep>("form")
  const [amount, setAmount] = useState("")
  const [phone, setPhone] = useState("")
  const [formError, setFormError] = useState<string | null>(null)
  const [resultMessage, setResultMessage] = useState<string | null>(null)
  const [activeTopupId, setActiveTopupId] = useState<string | null>(null)
  const pollRef = useRef<NodeJS.Timeout | null>(null)
  const pollCountRef = useRef(0)

  const fetchWallet = useCallback(async (showSpinner = false) => {
    if (showSpinner) setRefreshing(true)
    try {
      const res = await fetch("/api/payments/payhero/wallet")
      const data = await res.json()
      if (res.ok) {
        setWallet(data)
        setWalletError(null)
      } else {
        setWalletError(data.error || "Failed to load wallet")
      }
    } catch {
      setWalletError("Failed to load wallet balance")
    } finally {
      setWalletLoading(false)
      setRefreshing(false)
    }
  }, [])

  const fetchHistory = useCallback(async () => {
    try {
      const res = await fetch("/api/payments/payhero/wallet/topup")
      if (res.ok) {
        const data = await res.json()
        setHistory(data.topups || [])
      }
    } catch {
      // History is non-critical.
    } finally {
      setHistoryLoading(false)
    }
  }, [])

  useEffect(() => {
    queueMicrotask(fetchWallet)
    queueMicrotask(fetchHistory)
  }, [fetchWallet, fetchHistory])

  const stopPolling = useCallback(() => {
    if (pollRef.current) {
      clearInterval(pollRef.current)
      pollRef.current = null
    }
  }, [])

  useEffect(() => {
    return () => stopPolling()
  }, [stopPolling])

  const checkTopup = useCallback(
    async (topupId: string) => {
      try {
        const res = await fetch(
          `/api/payments/payhero/wallet/topup?id=${encodeURIComponent(topupId)}`
        )
        const data = await res.json()
        const status = data.topup?.status

        if (status === "completed") {
          stopPolling()
          setTopupStep("success")
          setResultMessage(`Wallet credited — reference ${data.topup.reference || ""}`.trim())
          fetchWallet(true)
          fetchHistory()
          return true
        }

        if (status === "failed" || status === "expired") {
          stopPolling()
          setTopupStep("failed")
          setResultMessage(
            data.topup?.result_description ||
              (status === "expired" ? "Top-up timed out awaiting confirmation" : "Top-up failed")
          )
          fetchHistory()
          return true
        }

        pollCountRef.current += 1
        if (pollCountRef.current >= 60) {
          stopPolling()
          setTopupStep("failed")
          setResultMessage(
            "Still awaiting confirmation. Check the PayHero dashboard — the wallet refreshes once PayHero confirms."
          )
          fetchHistory()
          return true
        }
        return false
      } catch {
        return false
      }
    },
    [stopPolling, fetchWallet, fetchHistory]
  )

  const startPolling = useCallback(
    (topupId: string) => {
      setActiveTopupId(topupId)
      setTopupStep("processing")
      setResultMessage(null)
      pollCountRef.current = 0
      stopPolling()
      pollRef.current = setInterval(() => {
        checkTopup(topupId)
      }, 3000)
    },
    [checkTopup, stopPolling]
  )

  async function handleTopupSubmit() {
    setFormError(null)

    const amountNum = Number(amount)
    if (!Number.isFinite(amountNum) || amountNum < 1) {
      setFormError("Enter a valid amount (min 1 KES)")
      return
    }
    if (!phone.trim()) {
      setFormError("M-Pesa phone number is required")
      return
    }

    setTopupStep("processing")
    try {
      const res = await fetch("/api/payments/payhero/wallet/topup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ amount: amountNum, phone_number: phone.trim() }),
      })
      const data = await res.json()

      if (res.status === 409 && data.topup_id) {
        // A top-up is already awaiting confirmation — resume polling it.
        startPolling(data.topup_id)
        return
      }

      if (!res.ok) {
        setTopupStep("form")
        setFormError(data.error || "Failed to start top-up")
        return
      }

      startPolling(data.topup.id)
    } catch {
      setTopupStep("form")
      setFormError("Network error. Please try again.")
    }
  }

  function closeTopupDialog(open: boolean) {
    if (!open && topupStep === "processing") return
    stopPolling()
    setTopupOpen(open)
    if (!open) {
      setTopupStep("form")
      setAmount("")
      setPhone("")
      setFormError(null)
      setResultMessage(null)
      setActiveTopupId(null)
      pollCountRef.current = 0
    }
  }

  return (
    <Card className="p-6">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <div>
          <h2 className="text-lg font-semibold flex items-center gap-2">
            <Wallet className="h-5 w-5 text-green-600" />
            Service Wallet
          </h2>
          <p className="text-sm text-muted-foreground mt-1">
            Your actual PayHero service wallet — used to settle M-Pesa collections.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant="ghost"
            size="icon"
            className="h-8 w-8"
            onClick={() => fetchWallet(true)}
            disabled={refreshing}
            title="Refresh balance"
          >
            <RefreshCw className={refreshing ? "h-3.5 w-3.5 animate-spin" : "h-3.5 w-3.5"} />
          </Button>
          {canManage && (
            <Button size="sm" onClick={() => setTopupOpen(true)} disabled={!!walletError}>
              <ArrowUpFromLine className="h-4 w-4 mr-1.5" />
              Top Up Wallet
            </Button>
          )}
        </div>
      </div>

      {walletLoading ? (
        <div className="h-24 rounded-xl border bg-card animate-pulse" />
      ) : walletError ? (
        <div className="rounded-lg border bg-muted/50 p-4 text-sm text-muted-foreground">
          {walletError}
        </div>
      ) : (
        <div className="space-y-3">
          <div className="flex flex-wrap items-end justify-between gap-3 rounded-xl border p-4">
            <div>
              <p className="text-xs text-muted-foreground">Available Balance</p>
              <p className="text-3xl font-bold mt-1">
                {wallet?.balance !== null && wallet?.balance !== undefined
                  ? formatCurrency(wallet.balance)
                  : "—"}
                {wallet?.balance !== null && wallet?.balance !== undefined && (
                  <span className="text-sm font-medium text-muted-foreground ml-1.5">
                    {wallet.currency}
                  </span>
                )}
              </p>
            </div>
            <div className="text-right text-xs text-muted-foreground space-y-0.5">
              <p className="font-mono">Account: {wallet?.account_id || "—"}</p>
              <p>
                Refreshed{" "}
                {wallet?.refreshed_at ? new Date(wallet.refreshed_at).toLocaleTimeString() : "—"}
              </p>
            </div>
          </div>

          {wallet?.low_balance && (
            <div className="flex items-center gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              Low balance — below {formatCurrency(wallet.low_balance_threshold)} threshold. Top up
              to keep collecting payments.
            </div>
          )}

          {historyLoading ? (
            <div className="h-16 rounded-lg border animate-pulse" />
          ) : history.length > 0 ? (
            <div className="space-y-2">
              <p className="text-xs font-medium text-muted-foreground">Recent Top-Ups</p>
              {history.slice(0, 5).map((row) => {
                const statusConfig = TOPUP_STATUS_CONFIG[row.status] || TOPUP_STATUS_CONFIG.expired
                return (
                  <div
                    key={row.id}
                    className="flex items-center gap-3 rounded-lg border px-3 py-2 text-sm"
                  >
                    <span className="font-medium shrink-0">{formatCurrency(Number(row.amount))}</span>
                    <span className="text-muted-foreground font-mono text-xs truncate flex-1">
                      {row.reference}
                    </span>
                    <span className="text-xs text-muted-foreground shrink-0 hidden sm:block">
                      {row.phone_number}
                    </span>
                    <Badge className={`shrink-0 text-[10px] ${statusConfig.className}`}>
                      {statusConfig.label}
                    </Badge>
                  </div>
                )
              })}
            </div>
          ) : null}
        </div>
      )}

      <Dialog open={topupOpen} onOpenChange={closeTopupDialog}>
        <DialogContent className="sm:max-w-md" onPointerDownOutside={(e) => {
          if (topupStep === "processing") e.preventDefault()
        }}>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <ArrowUpFromLine className="h-5 w-5" />
              Top Up Service Wallet
            </DialogTitle>
            <DialogDescription>
              An M-Pesa STK Push will be sent — the wallet is only credited after PayHero confirms.
            </DialogDescription>
          </DialogHeader>

          {topupStep === "form" && (
            <div className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="topup-amount">Amount (KES)</Label>
                <Input
                  id="topup-amount"
                  type="number"
                  min={1}
                  placeholder="e.g. 2000"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  autoFocus
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="topup-phone">M-Pesa Phone Number</Label>
                <Input
                  id="topup-phone"
                  type="tel"
                  placeholder="07XXXXXXXX"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") handleTopupSubmit()
                  }}
                />
                <p className="text-xs text-muted-foreground">
                  The number that will authorize the STK Push
                </p>
              </div>

              {formError && <p className="text-sm text-destructive">{formError}</p>}

              <div className="flex gap-2">
                <Button variant="outline" className="flex-1" onClick={() => closeTopupDialog(false)}>
                  Cancel
                </Button>
                <Button
                  className="flex-1 bg-green-600 hover:bg-green-700"
                  onClick={handleTopupSubmit}
                >
                  Send Top-Up Request
                </Button>
              </div>
            </div>
          )}

          {topupStep === "processing" && (
            <div className="flex flex-col items-center py-6 space-y-4">
              <Loader2 className="h-12 w-12 text-green-600 animate-spin" />
              <div className="text-center space-y-1">
                <p className="font-medium">Awaiting M-Pesa confirmation...</p>
                <p className="text-sm text-muted-foreground">
                  Approve the prompt on the phone to credit the wallet
                </p>
              </div>
              <div className="flex items-center gap-2 text-xs text-muted-foreground">
                <Clock className="h-3 w-3" />
                <span>Reference: {activeTopupId ? "checking..." : ""}</span>
              </div>
            </div>
          )}

          {topupStep === "success" && (
            <div className="flex flex-col items-center py-6 space-y-4">
              <CheckCircle2 className="h-12 w-12 text-green-600" />
              <div className="text-center space-y-1">
                <p className="text-lg font-bold text-green-600">Wallet Credited</p>
                <p className="text-sm text-muted-foreground">{resultMessage}</p>
              </div>
              <Button className="w-full" onClick={() => closeTopupDialog(false)}>
                Done
              </Button>
            </div>
          )}

          {topupStep === "failed" && (
            <div className="flex flex-col items-center py-6 space-y-4">
              <XCircle className="h-12 w-12 text-destructive" />
              <div className="text-center space-y-1">
                <p className="text-lg font-bold text-destructive">Top-Up Not Confirmed</p>
                <p className="text-sm text-muted-foreground">{resultMessage}</p>
              </div>
              <div className="flex gap-2 w-full">
                <Button variant="outline" className="flex-1" onClick={() => closeTopupDialog(false)}>
                  Close
                </Button>
                <Button
                  className="flex-1"
                  onClick={() => {
                    setTopupStep("form")
                    setResultMessage(null)
                  }}
                >
                  Try Again
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </Card>
  )
}
