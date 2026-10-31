"use client"

import { useState } from "react"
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
import { Smartphone, CreditCard, Building2, Loader2, CheckCircle2, ExternalLink, Copy, Check } from "lucide-react"
import { cn } from "@/lib/utils"
import toast from "react-hot-toast"

type ChannelType = "till" | "paybill" | "bank"

type Step = "guide" | "select" | "details" | "connecting" | "success"
type ConnectMode = "register" | "manual"

interface ConnectChannelDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  onSuccess: () => void
}

export function ConnectChannelDialog({ open, onOpenChange, onSuccess }: ConnectChannelDialogProps) {
  const [step, setStep] = useState<Step>("guide")
  const [channelType, setChannelType] = useState<ChannelType | null>(null)
  const [mode, setMode] = useState<ConnectMode>("register")
  const [copied, setCopied] = useState(false)
  const [successMessage, setSuccessMessage] = useState<string | null>(null)
  const [formData, setFormData] = useState({
    display_name: "",
    till_number: "",
    paybill_number: "",
    account_reference: "",
    bank_name: "",
    payhero_channel_id: "",
  })
  const [error, setError] = useState<string | null>(null)

  function reset() {
    setStep("guide")
    setChannelType(null)
    setMode("register")
    setSuccessMessage(null)
    setFormData({
      display_name: "",
      till_number: "",
      paybill_number: "",
      account_reference: "",
      bank_name: "",
      payhero_channel_id: "",
    })
    setError(null)
    setCopied(false)
  }

  function handleOpenChange(isOpen: boolean) {
    if (!isOpen) reset()
    onOpenChange(isOpen)
  }

  function handleSelectType(type: ChannelType) {
    setChannelType(type)
    setStep("details")
  }

  function copyUrl() {
    navigator.clipboard.writeText("https://app.payhero.co.ke")
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  async function handleSubmit() {
    setError(null)

    if (mode === "manual" && !formData.payhero_channel_id) {
      setError("PayHero Channel ID is required. Find this in your PayHero portal under Account > Payment Channels.")
      return
    }

    if (!formData.display_name) {
      setError("Display name is required")
      return
    }

    if (channelType === "till" && !formData.till_number) {
      setError("Till number is required")
      return
    }

    if (channelType === "paybill" && !formData.paybill_number) {
      setError("PayBill number is required")
      return
    }

    setStep("connecting")

    try {
      const endpoint = mode === "register" ? "/api/payment-channels/register" : "/api/payment-channels"
      const body =
        mode === "register"
          ? {
              channel_type: channelType,
              display_name: formData.display_name,
              till_number: formData.till_number || null,
              paybill_number: formData.paybill_number || null,
              account_reference: formData.account_reference || null,
              bank_name: formData.bank_name || null,
            }
          : {
              channel_type: channelType,
              payhero_channel_id: parseInt(formData.payhero_channel_id),
              display_name: formData.display_name,
              till_number: formData.till_number || null,
              paybill_number: formData.paybill_number || null,
              account_reference: formData.account_reference || null,
              bank_name: formData.bank_name || null,
              is_default: true,
            }

      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      })

      const data = await res.json()

      if (!res.ok) {
        setStep("details")
        setError(data.error || "Failed to connect payment channel")
        return
      }

      setSuccessMessage(data.message || null)
      setStep("success")
      toast.success(data.message || "Payment channel connected!")
      setTimeout(() => {
        handleOpenChange(false)
        onSuccess()
      }, 2000)
    } catch {
      setStep("details")
      setError("Network error. Please try again.")
    }
  }

  const channelOptions = [
    {
      type: "till" as ChannelType,
      label: "M-Pesa Till",
      description: "Accept payments through your M-Pesa Till number",
      icon: Smartphone,
      color: "border-green-200 hover:border-green-400 hover:bg-green-50",
    },
    {
      type: "paybill" as ChannelType,
      label: "M-Pesa PayBill",
      description: "Accept payments through your M-Pesa PayBill number",
      icon: CreditCard,
      color: "border-blue-200 hover:border-blue-400 hover:bg-blue-50",
    },
    {
      type: "bank" as ChannelType,
      label: "Bank",
      description: "Accept payments through a bank payment channel",
      icon: Building2,
      color: "border-purple-200 hover:border-purple-400 hover:bg-purple-50",
    },
  ]

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="sm:max-w-lg max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>
            {step === "guide" && "Set Up M-Pesa Payments"}
            {step === "select" && "Connect Payment Channel"}
            {step === "details" && "Enter Channel Details"}
            {step === "connecting" && "Connecting..."}
            {step === "success" && "Connected!"}
          </DialogTitle>
          <DialogDescription>
            {step === "guide" && "Follow these steps to start accepting M-Pesa payments"}
            {step === "select" && "Select the type of payment channel to connect"}
            {step === "details" && "Enter your payment channel details"}
            {step === "connecting" && "Connecting your payment channel..."}
            {step === "success" && "Payment channel connected successfully!"}
          </DialogDescription>
        </DialogHeader>

        {step === "guide" && (
          <div className="space-y-5">
            <div className="space-y-4">
              <div className="flex gap-3">
                <div className="h-7 w-7 rounded-full bg-green-100 text-green-700 flex items-center justify-center shrink-0 text-xs font-bold">
                  1
                </div>
                <div>
                  <p className="font-medium text-sm">Create a PayHero Account</p>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    Go to{" "}
                    <a
                      href="https://app.payhero.co.ke"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-primary underline inline-flex items-center gap-1"
                    >
                      app.payhero.co.ke <ExternalLink className="h-3 w-3" />
                    </a>
                    {" "}and sign up for an account.
                  </p>
                </div>
              </div>

              <div className="flex gap-3">
                <div className="h-7 w-7 rounded-full bg-green-100 text-green-700 flex items-center justify-center shrink-0 text-xs font-bold">
                  2
                </div>
                <div>
                  <p className="font-medium text-sm">Add Your Payment Channel</p>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    In your PayHero dashboard, go to <span className="font-medium">Account &rarr; Payment Channels</span> and add your M-Pesa Till or PayBill number.
                  </p>
                </div>
              </div>

              <div className="flex gap-3">
                <div className="h-7 w-7 rounded-full bg-green-100 text-green-700 flex items-center justify-center shrink-0 text-xs font-bold">
                  3
                </div>
                <div>
                  <p className="font-medium text-sm">Copy Your Channel ID</p>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    After adding your channel, PayHero assigns it a <span className="font-medium">Channel ID</span> number. Copy this number.
                  </p>
                </div>
              </div>

              <div className="flex gap-3">
                <div className="h-7 w-7 rounded-full bg-blue-100 text-blue-700 flex items-center justify-center shrink-0 text-xs font-bold">
                  4
                </div>
                <div>
                  <p className="font-medium text-sm">Connect Here</p>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    Come back here to register the channel with PayHero directly — or paste an
                    existing Channel ID if you already created one.
                  </p>
                </div>
              </div>
            </div>

            <div className="rounded-lg bg-muted p-3 flex items-center justify-between">
              <span className="text-xs text-muted-foreground">app.payhero.co.ke</span>
              <Button variant="ghost" size="sm" className="h-7 gap-1.5 text-xs" onClick={copyUrl}>
                {copied ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                {copied ? "Copied" : "Copy Link"}
              </Button>
            </div>

            <div className="flex gap-2">
              <Button variant="outline" className="flex-1" onClick={() => handleOpenChange(false)}>
                Cancel
              </Button>
              <Button className="flex-1" onClick={() => setStep("select")}>
                Get Started
              </Button>
            </div>
          </div>
        )}

        {step === "select" && (
          <div className="grid gap-3">
            {channelOptions.map((option) => {
              const Icon = option.icon
              return (
                <button
                  key={option.type}
                  onClick={() => handleSelectType(option.type)}
                  className={cn(
                    "flex items-center gap-4 rounded-xl border-2 p-4 text-left transition-all",
                    option.color
                  )}
                >
                  <Icon className="h-6 w-6 shrink-0" />
                  <div>
                    <p className="font-medium">{option.label}</p>
                    <p className="text-xs text-muted-foreground">{option.description}</p>
                  </div>
                </button>
              )
            })}

            <Button variant="ghost" size="sm" className="text-xs mt-1" onClick={() => setStep("guide")}>
              &larr; Back to setup guide
            </Button>
          </div>
        )}

        {step === "details" && channelType && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-1 rounded-lg bg-muted p-1">
              <button
                type="button"
                onClick={() => {
                  setMode("register")
                  setError(null)
                }}
                className={cn(
                  "rounded-md px-3 py-2 text-xs font-medium transition-colors min-h-[36px]",
                  mode === "register"
                    ? "bg-background shadow-sm text-foreground"
                    : "text-muted-foreground hover:text-foreground"
                )}
              >
                Register with PayHero
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode("manual")
                  setError(null)
                }}
                className={cn(
                  "rounded-md px-3 py-2 text-xs font-medium transition-colors min-h-[36px]",
                  mode === "manual"
                    ? "bg-background shadow-sm text-foreground"
                    : "text-muted-foreground hover:text-foreground"
                )}
              >
                I have a Channel ID
              </button>
            </div>

            {mode === "register" && (
              <p className="text-xs text-muted-foreground">
                Quantum POS will register this channel through the PayHero API using your connected
                account credentials. New channels may show <span className="font-medium">Pending</span>{" "}
                until PayHero approves them.
              </p>
            )}

            {mode === "manual" && (
              <div className="space-y-2">
                <Label htmlFor="payhero_channel_id">
                  PayHero Channel ID <span className="text-destructive">*</span>
                </Label>
                <Input
                  id="payhero_channel_id"
                  type="number"
                  placeholder="e.g. 911"
                  value={formData.payhero_channel_id}
                  onChange={(e) => setFormData({ ...formData, payhero_channel_id: e.target.value })}
                />
                <p className="text-xs text-muted-foreground">
                  Find this in your PayHero portal under Account &gt; Payment Channels
                </p>
              </div>
            )}

            <div className="space-y-2">
              <Label htmlFor="display_name">
                Display Name <span className="text-destructive">*</span>
              </Label>
              <Input
                id="display_name"
                placeholder={
                  channelType === "till"
                    ? "e.g. My Shop Till"
                    : channelType === "paybill"
                    ? "e.g. My Business PayBill"
                    : "e.g. Business Bank Account"
                }
                value={formData.display_name}
                onChange={(e) => setFormData({ ...formData, display_name: e.target.value })}
              />
            </div>

            {channelType === "till" && (
              <div className="space-y-2">
                <Label htmlFor="till_number">
                  Till Number <span className="text-destructive">*</span>
                </Label>
                <Input
                  id="till_number"
                  placeholder="e.g. 123456"
                  value={formData.till_number}
                  onChange={(e) => setFormData({ ...formData, till_number: e.target.value })}
                />
              </div>
            )}

            {channelType === "paybill" && (
              <>
                <div className="space-y-2">
                  <Label htmlFor="paybill_number">
                    PayBill Number <span className="text-destructive">*</span>
                  </Label>
                  <Input
                    id="paybill_number"
                    placeholder="e.g. 123456"
                    value={formData.paybill_number}
                    onChange={(e) => setFormData({ ...formData, paybill_number: e.target.value })}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="account_reference">Account Number / Reference</Label>
                  <Input
                    id="account_reference"
                    placeholder="e.g. ACCOUNT001"
                    value={formData.account_reference}
                    onChange={(e) => setFormData({ ...formData, account_reference: e.target.value })}
                  />
                </div>
              </>
            )}

            {channelType === "bank" && (
              <>
                <div className="space-y-2">
                  <Label htmlFor="bank_name">
                    Bank Name <span className="text-destructive">*</span>
                  </Label>
                  <Input
                    id="bank_name"
                    placeholder="e.g. Equity Bank"
                    value={formData.bank_name}
                    onChange={(e) => setFormData({ ...formData, bank_name: e.target.value })}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="paybill_number">PayBill / Business Number</Label>
                  <Input
                    id="paybill_number"
                    placeholder="e.g. 123456"
                    value={formData.paybill_number}
                    onChange={(e) => setFormData({ ...formData, paybill_number: e.target.value })}
                  />
                </div>
              </>
            )}

            {error && (
              <p className="text-sm text-destructive">{error}</p>
            )}

            <div className="flex gap-2">
              <Button variant="outline" className="flex-1" onClick={() => setStep("select")}>
                Back
              </Button>
              <Button className="flex-1" onClick={handleSubmit}>
                {mode === "register"
                  ? "Register with PayHero"
                  : `Connect ${channelType === "till" ? "Till" : channelType === "paybill" ? "PayBill" : "Bank"}`}
              </Button>
            </div>
          </div>
        )}

        {step === "connecting" && (
          <div className="flex flex-col items-center py-8 space-y-4">
            <Loader2 className="h-12 w-12 text-primary animate-spin" />
            <p className="text-sm text-muted-foreground">Connecting your payment channel...</p>
          </div>
        )}

        {step === "success" && (
          <div className="flex flex-col items-center py-8 space-y-4">
            <CheckCircle2 className="h-12 w-12 text-green-600" />
            <div className="text-center">
              <p className="text-lg font-bold text-green-600">
                {successMessage?.toLowerCase().includes("pending") ? "Submitted!" : "Connected!"}
              </p>
              <p className="text-sm text-muted-foreground mt-1">
                {successMessage ||
                  "Your payment channel is now active and set as default"}
              </p>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}
