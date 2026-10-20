"use client"

import { useState, useEffect, useCallback } from "react"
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
import { Plug, Loader2, Unplug, ShieldCheck, AlertCircle, RefreshCw } from "lucide-react"
import toast from "react-hot-toast"
import { useAuth } from "@/hooks/use-auth"

interface ConnectionInfo {
  api_username_masked: string | null
  account_id: string | null
  currency: string
  status: "connected" | "error"
  last_error: string | null
  last_verified_at: string | null
  updated_at?: string
}

interface ConnectionState {
  connected: boolean
  source: "tenant" | "platform" | "none"
  connection: ConnectionInfo | null
}

const STATUS_CONFIG = {
  connected: { label: "Connected", className: "bg-green-100 text-green-700" },
  error: { label: "Connection Error", className: "bg-red-100 text-red-700" },
} as const

export function PayheroConnectionCard() {
  const { user } = useAuth()
  const isOwner = user?.role === "owner"

  const [state, setState] = useState<ConnectionState | null>(null)
  const [loading, setLoading] = useState(true)
  const [formOpen, setFormOpen] = useState(false)
  const [apiUsername, setApiUsername] = useState("")
  const [apiPassword, setApiPassword] = useState("")
  const [saving, setSaving] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)
  const [disconnecting, setDisconnecting] = useState(false)

  const fetchConnection = useCallback(async () => {
    try {
      const res = await fetch("/api/payments/payhero/connection")
      if (res.ok) {
        const data = await res.json()
        setState(data)
      }
    } catch {
      // Keep previous state on network failure.
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    queueMicrotask(fetchConnection)
  }, [fetchConnection])

  function openForm() {
    setApiUsername("")
    setApiPassword("")
    setFormError(null)
    setFormOpen(true)
  }

  async function handleConnect() {
    setFormError(null)
    if (!apiUsername.trim() || !apiPassword.trim()) {
      setFormError("Both API username and password are required")
      return
    }
    setSaving(true)
    try {
      const res = await fetch("/api/payments/payhero/connection", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          api_username: apiUsername.trim(),
          api_password: apiPassword.trim(),
        }),
      })
      const data = await res.json()
      if (!res.ok) {
        setFormError(data.error || "Failed to connect PayHero")
        return
      }
      toast.success(
        data.warning
          ? data.warning
          : data.verified
          ? "PayHero account connected and verified"
          : "PayHero account saved"
      )
      setFormOpen(false)
      fetchConnection()
    } catch {
      setFormError("Network error. Please try again.")
    } finally {
      setSaving(false)
    }
  }

  async function handleDisconnect() {
    const confirmed = window.confirm(
      "Disconnect PayHero? New payments will stop and your channels will be deactivated. Historical transactions are kept."
    )
    if (!confirmed) return

    setDisconnecting(true)
    try {
      const res = await fetch("/api/payments/payhero/connection", { method: "DELETE" })
      const data = await res.json()
      if (!res.ok) {
        toast.error(data.error || "Failed to disconnect")
        return
      }
      toast.success("PayHero disconnected")
      fetchConnection()
    } catch {
      toast.error("Network error. Please try again.")
    } finally {
      setDisconnecting(false)
    }
  }

  const statusConfig = state?.connection ? STATUS_CONFIG[state.connection.status] : null

  return (
    <Card className="p-6">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <div>
          <h2 className="text-lg font-semibold flex items-center gap-2">
            <Plug className="h-5 w-5 text-primary" />
            PayHero Account
          </h2>
          <p className="text-sm text-muted-foreground mt-1">
            Each business connects its own PayHero API credentials — stored encrypted, never shown again.
          </p>
        </div>

        {loading ? (
          <Badge className="gap-1 bg-muted text-muted-foreground">
            <Loader2 className="h-3 w-3 animate-spin" /> Loading
          </Badge>
        ) : state?.connected && state.connection ? (
          <div className="flex items-center gap-2">
            <Badge className={statusConfig?.className}>
              {state.connection.status === "connected" ? (
                <ShieldCheck className="h-3 w-3 mr-1" />
              ) : (
                <AlertCircle className="h-3 w-3 mr-1" />
              )}
              {statusConfig?.label}
            </Badge>
            <Button variant="ghost" size="icon" className="h-8 w-8" onClick={fetchConnection} title="Refresh">
              <RefreshCw className="h-3.5 w-3.5" />
            </Button>
          </div>
        ) : (
          <Badge
            className={
              state?.source === "platform"
                ? "bg-blue-100 text-blue-700"
                : "bg-muted text-muted-foreground"
            }
          >
            {state?.source === "platform" ? "Platform credentials active" : "Disconnected"}
          </Badge>
        )}
      </div>

      {loading ? (
        <div className="h-20 rounded-xl border bg-card animate-pulse" />
      ) : state?.connected && state.connection ? (
        <div className="space-y-4">
          {state.connection.status === "error" && state.connection.last_error && (
            <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
              {state.connection.last_error}
            </div>
          )}

          <div className="grid gap-3 sm:grid-cols-3">
            <div className="rounded-lg border p-3">
              <p className="text-xs text-muted-foreground">API User</p>
              <p className="text-sm font-medium font-mono mt-0.5">
                {state.connection.api_username_masked || "—"}
              </p>
            </div>
            <div className="rounded-lg border p-3">
              <p className="text-xs text-muted-foreground">Wallet Account</p>
              <p className="text-sm font-medium font-mono mt-0.5">
                {state.connection.account_id || "—"}
              </p>
            </div>
            <div className="rounded-lg border p-3">
              <p className="text-xs text-muted-foreground">Last Verified</p>
              <p className="text-sm font-medium mt-0.5">
                {state.connection.last_verified_at
                  ? new Date(state.connection.last_verified_at).toLocaleString()
                  : "Not verified yet"}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <Button variant="outline" size="sm" onClick={openForm}>
              Replace Credentials
            </Button>
            {isOwner && (
              <Button
                variant="ghost"
                size="sm"
                className="text-destructive hover:text-destructive"
                onClick={handleDisconnect}
                disabled={disconnecting}
              >
                {disconnecting ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Unplug className="h-4 w-4 mr-1.5" />
                )}
                Disconnect
              </Button>
            )}
          </div>
        </div>
      ) : (
        <div className="flex flex-col sm:flex-row sm:items-center gap-3 justify-between">
          <div className="text-sm text-muted-foreground">
            {state?.source === "platform"
              ? "The platform's PayHero credentials are being used as a fallback. Connect your own account to use your own PayHero wallet, channels, and top-ups."
              : "No PayHero account connected. Add your PayHero API username and password to accept M-Pesa payments."}
          </div>
          <Button onClick={openForm} className="shrink-0">
            <Plug className="h-4 w-4 mr-2" />
            Connect PayHero
          </Button>
        </div>
      )}

      <Dialog open={formOpen} onOpenChange={(open) => !saving && setFormOpen(open)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Connect PayHero Account</DialogTitle>
            <DialogDescription>
              Found in your PayHero portal under Account &rarr; API Credentials. The password is
              encrypted with AES-256-GCM and never returned to the browser.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="ph-api-username">API Username</Label>
              <Input
                id="ph-api-username"
                autoComplete="off"
                placeholder="e.g. quantum_shop"
                value={apiUsername}
                onChange={(e) => setApiUsername(e.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="ph-api-password">API Password</Label>
              <Input
                id="ph-api-password"
                type="password"
                autoComplete="new-password"
                placeholder="PayHero API password"
                value={apiPassword}
                onChange={(e) => setApiPassword(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") handleConnect()
                }}
              />
            </div>

            {formError && <p className="text-sm text-destructive">{formError}</p>}

            <div className="flex gap-2">
              <Button
                variant="outline"
                className="flex-1"
                onClick={() => setFormOpen(false)}
                disabled={saving}
              >
                Cancel
              </Button>
              <Button className="flex-1" onClick={handleConnect} disabled={saving}>
                {saving ? (
                  <>
                    <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                    Connecting...
                  </>
                ) : (
                  "Validate & Connect"
                )}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </Card>
  )
}
