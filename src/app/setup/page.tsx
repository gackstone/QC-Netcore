"use client"

import { useState, useEffect } from "react"
import { useRouter } from "next/navigation"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import toast from "react-hot-toast"

export default function SetupPage() {
  const router = useRouter()
  const [loading, setLoading] = useState(false)
  const [checking, setChecking] = useState(true)
  const [hasOwner, setHasOwner] = useState(false)
  const [formData, setFormData] = useState({
    company_name: "",
    phone: "",
    company_email: "",
    address: "",
    city: "",
    currency: "KES",
    admin_name: "",
    admin_email: "",
    password: "",
    confirm_password: "",
  })

  useEffect(() => {
    async function checkSetup() {
      try {
        const res = await fetch("/api/setup")
        const data = await res.json()
        if (data.hasOwner) setHasOwner(true)
      } catch { /* ignore */ }
      setChecking(false)
    }
    checkSetup()
  }, [])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()

    if (!formData.company_name.trim()) {
      toast.error("Business name is required")
      return
    }
    if (!formData.admin_name.trim()) {
      toast.error("Your name is required")
      return
    }
    if (!formData.admin_email.trim()) {
      toast.error("Email is required")
      return
    }
    if (formData.password.length < 6) {
      toast.error("Password must be at least 6 characters")
      return
    }
    if (formData.password !== formData.confirm_password) {
      toast.error("Passwords do not match")
      return
    }

    setLoading(true)

    try {
      const res = await fetch("/api/setup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          company_name: formData.company_name.trim(),
          phone: formData.phone.trim(),
          email: formData.company_email.trim(),
          address: formData.address.trim(),
          city: formData.city.trim(),
          currency: formData.currency,
          admin_name: formData.admin_name.trim(),
          admin_email: formData.admin_email.trim().toLowerCase(),
          admin_password: formData.password,
        }),
      })

      const result = await res.json()

      if (!res.ok) {
        throw new Error(result.error || "Setup failed")
      }

      toast.success("Business created! You can now log in.")
      router.push("/login")
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Setup failed")
    } finally {
      setLoading(false)
    }
  }

  if (checking) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" />
      </div>
    )
  }

  if (hasOwner) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background p-4">
        <Card className="w-full max-w-md">
          <CardHeader className="text-center">
            <CardTitle>Setup Complete</CardTitle>
            <CardDescription>An admin account already exists. Please log in.</CardDescription>
          </CardHeader>
          <CardContent>
            <Button className="w-full" onClick={() => router.push("/login")}>Go to Login</Button>
          </CardContent>
        </Card>
      </div>
    )
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-background p-4">
      <Card className="w-full max-w-lg">
        <CardHeader className="text-center">
          <CardTitle className="text-2xl font-bold">Quantum POS Setup</CardTitle>
          <CardDescription>Create your business and admin account to get started</CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-5">
            <div className="space-y-3">
              <p className="text-sm font-semibold text-muted-foreground uppercase tracking-wide">Business Details</p>
              <div className="space-y-2">
                <Label htmlFor="company_name">Business Name <span className="text-destructive">*</span></Label>
                <Input
                  id="company_name"
                  placeholder="e.g. My Shop"
                  value={formData.company_name}
                  onChange={(e) => setFormData({ ...formData, company_name: e.target.value })}
                  autoFocus
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-2">
                  <Label htmlFor="phone">Phone</Label>
                  <Input id="phone" placeholder="+254 700 000 000" value={formData.phone} onChange={(e) => setFormData({ ...formData, phone: e.target.value })} />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="company_email">Email</Label>
                  <Input id="company_email" type="email" placeholder="info@shop.com" value={formData.company_email} onChange={(e) => setFormData({ ...formData, company_email: e.target.value })} />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-2">
                  <Label htmlFor="address">Address</Label>
                  <Input id="address" placeholder="Street address" value={formData.address} onChange={(e) => setFormData({ ...formData, address: e.target.value })} />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="city">City</Label>
                  <Input id="city" placeholder="Nairobi" value={formData.city} onChange={(e) => setFormData({ ...formData, city: e.target.value })} />
                </div>
              </div>
            </div>

            <div className="space-y-3">
              <p className="text-sm font-semibold text-muted-foreground uppercase tracking-wide">Admin Account</p>
              <div className="space-y-2">
                <Label htmlFor="admin_name">Your Name <span className="text-destructive">*</span></Label>
                <Input id="admin_name" placeholder="John Doe" value={formData.admin_name} onChange={(e) => setFormData({ ...formData, admin_name: e.target.value })} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="admin_email">Email <span className="text-destructive">*</span></Label>
                <Input id="admin_email" type="email" placeholder="admin@example.com" value={formData.admin_email} onChange={(e) => setFormData({ ...formData, admin_email: e.target.value })} />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-2">
                  <Label htmlFor="password">Password <span className="text-destructive">*</span></Label>
                  <Input id="password" type="password" placeholder="Min 6 characters" value={formData.password} onChange={(e) => setFormData({ ...formData, password: e.target.value })} />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="confirm_password">Confirm <span className="text-destructive">*</span></Label>
                  <Input id="confirm_password" type="password" placeholder="Re-enter" value={formData.confirm_password} onChange={(e) => setFormData({ ...formData, confirm_password: e.target.value })} />
                </div>
              </div>
            </div>

            <Button type="submit" className="w-full" disabled={loading}>
              {loading ? "Creating..." : "Create Business & Admin Account"}
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  )
}
