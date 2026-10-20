"use client"

import { useState, useEffect, useCallback, useRef } from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog"
import { Smartphone, CheckCircle2, XCircle, Loader2, Clock, CreditCard } from "lucide-react"
import { formatCurrency, cn } from "@/lib/utils"
import type { ReceiptData } from "@/components/pos/receipt-dialog"

type MpesaStep = "input" | "processing" | "success" | "failed"

interface ChannelOption {
  id: string
  status: string
  display_name: string
  channel_type: "till" | "paybill" | "bank"
  till_number: string | null
  paybill_number: string | null
  is_default: boolean
}

interface MpesaPaymentDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  amount: number
  accountReference: string
  saleId?: string | null
  onPaymentSuccess: (mpesaReceipt: string, receipt: ReceiptData | null) => void
  onPaymentFailed: () => void
}

export function MpesaPaymentDialog({
  open,
  onOpenChange,
  amount,
  accountReference,
  saleId,
  onPaymentSuccess,
  onPaymentFailed,
}: MpesaPaymentDialogProps) {
  const [step, setStep] = useState<MpesaStep>("input")
  const [phoneNumber, setPhoneNumber] = useState("")
  const [error, setError] = useState<string | null>(null)
  const [paymentId, setPaymentId] = useState<string | null>(null)
  const [customerMessage, setCustomerMessage] = useState<string | null>(null)
  const [resultDesc, setResultDesc] = useState<string | null>(null)
  const [channels, setChannels] = useState<ChannelOption[]>([])
  const [selectedChannelId, setSelectedChannelId] = useState<string | null>(null)
  const pollingRef = useRef<NodeJS.Timeout | null>(null)
  const pollCountRef = useRef(0)
  const MAX_POLLS = 60

  const stopPolling = useCallback(() => {
    if (pollingRef.current) {
      clearInterval(pollingRef.current)
      pollingRef.current = null
    }
  }, [])

  const loadChannels = useCallback(async () => {
    try {
      const res = await fetch("/api/payment-channels")
      if (!res.ok) return
      const data = await res.json()
      const connected: ChannelOption[] = ((data.channels || []) as ChannelOption[]).filter(
        (c) => c.status === "connected"
      )
      setChannels(connected)
      setSelectedChannelId((current) => {
        if (current && connected.some((c) => c.id === current)) return current
        const defaultChannel = connected.find((c) => c.is_default)
        return defaultChannel?.id ?? connected[0]?.id ?? null
      })
    } catch {
      // Channel list is optional — stk-push falls back to the default channel.
    }
  }, [])

  const checkStatus = useCallback(async (pId: string) => {
    try {
      const res = await fetch(`/api/payments/${encodeURIComponent(pId)}/status`)
      const data = await res.json()

      if (data.status === "completed") {
        stopPolling()
        setStep("success")
        setResultDesc(data.result_description || "Payment received")
        const receipt: ReceiptData | null = data.receipt ?? null
        const mpesaReceipt: string = data.mpesa_receipt || ""
        setTimeout(() => {
          onPaymentSuccess(mpesaReceipt, receipt)
        }, 2000)
        return true
      }

      if (data.status === "failed" || data.status === "cancelled" || data.status === "expired") {
        stopPolling()
        setStep("failed")
        setResultDesc(data.result_description || "Payment failed or was cancelled")
        return true
      }

      pollCountRef.current += 1
      if (pollCountRef.current >= MAX_POLLS) {
        stopPolling()
        setStep("failed")
        setResultDesc("Payment timed out. Please check your M-Pesa messages.")
        return true
      }

      return false
    } catch {
      return false
    }
  }, [stopPolling, onPaymentSuccess])

  const initiateStkPush = useCallback(async () => {
    setError(null)
    setStep("processing")

    try {
      const res = await fetch("/api/payments/stk-push", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          phone_number: phoneNumber,
          amount,
          sale_id: saleId || undefined,
          payment_channel_id: selectedChannelId || undefined,
        }),
      })

      const data = await res.json()

      if (!res.ok) {
        setStep("failed")
        setResultDesc(data.error || "Failed to initiate payment")
        return
      }

      setPaymentId(data.payment_id)
      setCustomerMessage(data.message || "Check your phone for the M-Pesa prompt")
      setStep("processing")

      pollCountRef.current = 0
      pollingRef.current = setInterval(async () => {
        if (data.payment_id) {
          await checkStatus(data.payment_id)
        }
      }, 3000)
    } catch {
      setStep("failed")
      setResultDesc("Network error. Please try again.")
    }
  }, [phoneNumber, amount, saleId, selectedChannelId, checkStatus])

  useEffect(() => {
    return () => stopPolling()
  }, [stopPolling])

  useEffect(() => {
    if (open) {
      loadChannels()
    } else {
      stopPolling()
      setStep("input")
      setPhoneNumber("")
      setError(null)
      setPaymentId(null)
      setCustomerMessage(null)
      setResultDesc(null)
      setSelectedChannelId(null)
      pollCountRef.current = 0
    }
  }, [open, stopPolling, loadChannels])

  const handleClose = () => {
    if (step === "processing") return
    onOpenChange(false)
    if (step === "failed") {
      onPaymentFailed()
    }
  }

  return (
    <Dialog open={open} onOpenChange={handleClose}>
      <DialogContent className="sm:max-w-md" onPointerDownOutside={(e) => {
        if (step === "processing") e.preventDefault()
      }}>
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Smartphone className="h-5 w-5 text-green-600" />
            M-Pesa Payment
          </DialogTitle>
          <DialogDescription>
            {step === "input" && "Enter the customer's M-Pesa phone number"}
            {step === "processing" && "Waiting for customer to complete payment"}
            {step === "success" && "Payment received successfully"}
            {step === "failed" && "Payment could not be completed"}
          </DialogDescription>
        </DialogHeader>

        <div className="text-center py-2">
          <p className="text-2xl font-bold">{formatCurrency(amount)}</p>
          <p className="text-xs text-muted-foreground mt-1">Ref: {accountReference}</p>
        </div>

        {step === "input" && (
          <div className="space-y-4">
            {channels.length > 1 && (
              <div className="space-y-2">
                <Label>Payment Channel</Label>
                <div className="grid gap-1.5">
                  {channels.map((channel) => (
                    <button
                      key={channel.id}
                      type="button"
                      onClick={() => setSelectedChannelId(channel.id)}
                      className={cn(
                        "flex items-center gap-2 rounded-lg border px-3 py-2 text-left text-sm transition-colors min-h-[44px]",
                        selectedChannelId === channel.id
                          ? "border-primary bg-primary/5 font-medium"
                          : "hover:bg-muted"
                      )}
                    >
                      <CreditCard className="h-4 w-4 shrink-0 text-muted-foreground" />
                      <span className="flex-1 truncate">{channel.display_name}</span>
                      <span className="text-xs text-muted-foreground shrink-0">
                        {channel.channel_type === "till" && channel.till_number
                          ? `Till ${channel.till_number}`
                          : channel.channel_type === "paybill" && channel.paybill_number
                          ? `PayBill ${channel.paybill_number}`
                          : channel.channel_type === "bank"
                          ? "Bank"
                          : ""}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="space-y-2">
              <Label htmlFor="mpesa-phone">Phone Number</Label>
              <Input
                id="mpesa-phone"
                type="tel"
                placeholder="07XXXXXXXX"
                value={phoneNumber}
                onChange={(e) => setPhoneNumber(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && phoneNumber.length >= 10) initiateStkPush()
                }}
                autoFocus
              />
              <p className="text-xs text-muted-foreground">
                Safaricom M-Pesa number (07XX or 01XX)
              </p>
            </div>

            {error && (
              <p className="text-sm text-destructive">{error}</p>
            )}

            <div className="flex gap-2">
              <Button variant="outline" className="flex-1" onClick={handleClose}>
                Cancel
              </Button>
              <Button
                className="flex-1 bg-green-600 hover:bg-green-700"
                onClick={initiateStkPush}
                disabled={phoneNumber.length < 10 || (channels.length > 0 && !selectedChannelId)}
              >
                <Smartphone className="h-4 w-4 mr-2" />
                Send STK Push
              </Button>
            </div>
          </div>
        )}

        {step === "processing" && (
          <div className="flex flex-col items-center py-6 space-y-4">
            <div className="relative">
              <Loader2 className="h-16 w-16 text-green-600 animate-spin" />
              <Smartphone className="h-6 w-6 text-green-600 absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2" />
            </div>
            <div className="text-center space-y-1">
              <p className="font-medium">{customerMessage}</p>
              <p className="text-sm text-muted-foreground">
                Enter your M-Pesa PIN on your phone to complete payment
              </p>
            </div>
            <div className="flex items-center gap-2 text-xs text-muted-foreground">
              <Clock className="h-3 w-3" />
              <span>Waiting for confirmation...</span>
            </div>
            <Button variant="ghost" size="sm" onClick={() => {
              stopPolling()
              setStep("failed")
              setResultDesc("Payment cancelled by operator")
            }}>
              Cancel Payment
            </Button>
          </div>
        )}

        {step === "success" && (
          <div className="flex flex-col items-center py-6 space-y-4">
            <CheckCircle2 className="h-16 w-16 text-green-600" />
            <div className="text-center space-y-1">
              <p className="text-lg font-bold text-green-600">Payment Successful!</p>
              <p className="text-sm text-muted-foreground">{resultDesc}</p>
            </div>
          </div>
        )}

        {step === "failed" && (
          <div className="flex flex-col items-center py-6 space-y-4">
            <XCircle className="h-16 w-16 text-destructive" />
            <div className="text-center space-y-1">
              <p className="text-lg font-bold text-destructive">Payment Failed</p>
              <p className="text-sm text-muted-foreground">{resultDesc}</p>
            </div>
            <div className="flex gap-2 w-full">
              <Button variant="outline" className="flex-1" onClick={handleClose}>
                Close
              </Button>
              <Button
                className="flex-1 bg-green-600 hover:bg-green-700"
                onClick={() => {
                  setStep("input")
                  setError(null)
                  setResultDesc(null)
                }}
              >
                Try Again
              </Button>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}
