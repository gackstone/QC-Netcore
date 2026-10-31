"use client"

import { useEffect, useState, useCallback } from "react"
import { createClient } from "@/lib/supabase/client"
import { useAuth } from "@/hooks/use-auth"
import { useDebounce } from "@/hooks/use-debounce"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Card, CardContent } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogDescription,
} from "@/components/ui/dialog"
import { cn, formatCurrency } from "@/lib/utils"
import { customerSchema, type CustomerInput } from "@/lib/validations"
import { ITEMS_PER_PAGE } from "@/lib/constants"
import type { Customer } from "@/types"
import {
  Search,
  Plus,
  Pencil,
  Users,
  UserCheck,
  UserX,
  ChevronLeft,
  ChevronRight,
} from "lucide-react"
import toast from "react-hot-toast"

function formatCustomerError(
  error: { code?: string; message?: string; details?: string | null; hint?: string | null },
  actionLabel: string
): string {
  if (error.code === "23505") {
    return "A customer with these details already exists"
  }
  if (error.code === "23502") {
    return `Missing required field while trying to ${actionLabel}`
  }
  return error.message ? `Failed to ${actionLabel}: ${error.message}` : `Failed to ${actionLabel}`
}

export default function CustomersPage() {
  const { company } = useAuth()
  const [customers, setCustomers] = useState<Customer[]>([])
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState("")
  const debouncedSearch = useDebounce(search, 300)
  const [page, setPage] = useState(1)
  const [dialogOpen, setDialogOpen] = useState(false)
  const [editingCustomer, setEditingCustomer] = useState<Customer | null>(null)
  const [saving, setSaving] = useState(false)
  const [formErrors, setFormErrors] = useState<Record<string, string>>({})

  const [form, setForm] = useState<CustomerInput>({
    full_name: "",
    email: "",
    phone: "",
    address: "",
    tax_number: "",
    credit_limit: 0,
    notes: "",
    is_active: true,
  })

  const supabase = createClient()

  const fetchCustomers = useCallback(async () => {
    if (!company) return
    setLoading(true)

    let query = supabase
      .from("customers")
      .select("*", { count: "exact" })
      .eq("company_id", company.id)
      .is("deleted_at", null)

    if (debouncedSearch) {
      query = query.or(
        `full_name.ilike.%${debouncedSearch}%,email.ilike.%${debouncedSearch}%,phone.ilike.%${debouncedSearch}%`
      )
    }

    const from = (page - 1) * ITEMS_PER_PAGE
    const { data, count, error } = await query
      .order("created_at", { ascending: false })
      .range(from, from + ITEMS_PER_PAGE - 1)

    if (error) {
      console.error("[Customers] Failed to load customers:", {
        code: error.code,
        message: error.message,
        details: error.details,
        hint: error.hint,
      })
      toast.error("Failed to load customers")
    } else {
      setCustomers(data || [])
      setTotal(count || 0)
    }
    setLoading(false)
  }, [company, debouncedSearch, page])

  useEffect(() => {
    fetchCustomers()
  }, [fetchCustomers])

  useEffect(() => {
    setPage(1)
  }, [debouncedSearch])

  const totalPages = Math.ceil(total / ITEMS_PER_PAGE)

  const stats = {
    total: customers.length,
    active: customers.filter((c) => c.is_active).length,
    withBalance: customers.filter((c) => (Number(c.current_balance) || 0) > 0).length,
  }

  function openAddDialog() {
    setEditingCustomer(null)
    setForm({
      full_name: "",
      email: "",
      phone: "",
      address: "",
      tax_number: "",
      credit_limit: 0,
      notes: "",
      is_active: true,
    })
    setFormErrors({})
    setDialogOpen(true)
  }

  function openEditDialog(customer: Customer) {
    setEditingCustomer(customer)
    setForm({
      full_name: customer.full_name,
      email: customer.email || "",
      phone: customer.phone || "",
      address: customer.address || "",
      tax_number: customer.tax_number || "",
      credit_limit: Number(customer.credit_limit) || 0,
      notes: customer.notes || "",
      is_active: customer.is_active,
    })
    setFormErrors({})
    setDialogOpen(true)
  }

  async function handleSave() {
    if (!company || saving) return

    const result = customerSchema.safeParse(form)
    if (!result.success) {
      const errors: Record<string, string> = {}
      result.error.issues.forEach((issue) => {
        errors[String(issue.path[0])] = issue.message
      })
      setFormErrors(errors)
      return
    }

    setFormErrors({})
    setSaving(true)
    const payload = {
      ...result.data,
      company_id: company.id,
    }

    if (editingCustomer) {
      const { error } = await supabase
        .from("customers")
        .update({ ...payload, updated_at: new Date().toISOString() })
        .eq("id", editingCustomer.id)

      if (error) {
        console.error("[Customers] Failed to update customer:", {
          code: error.code,
          message: error.message,
          details: error.details,
          hint: error.hint,
        })
        toast.error(formatCustomerError(error, "update customer"))
      } else {
        toast.success("Customer updated")
        setDialogOpen(false)
        fetchCustomers()
      }
    } else {
      const { error } = await supabase.from("customers").insert({
        ...payload,
        current_balance: 0,
      })

      if (error) {
        console.error("[Customers] Failed to create customer:", {
          code: error.code,
          message: error.message,
          details: error.details,
          hint: error.hint,
        })
        toast.error(formatCustomerError(error, "create customer"))
      } else {
        toast.success("Customer added")
        setDialogOpen(false)
        fetchCustomers()
      }
    }
    setSaving(false)
  }

  async function handleDelete(customer: Customer) {
    if (!confirm(`Delete customer "${customer.full_name}"?`)) return

    const { error } = await supabase
      .from("customers")
      .update({ deleted_at: new Date().toISOString(), updated_at: new Date().toISOString() })
      .eq("id", customer.id)

    if (error) {
      console.error("[Customers] Failed to delete customer:", {
        code: error.code,
        message: error.message,
        details: error.details,
        hint: error.hint,
      })
      toast.error(formatCustomerError(error, "delete customer"))
    } else {
      toast.success("Customer deleted")
      fetchCustomers()
    }
  }

  return (
    <>
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold tracking-tight">Customers</h1>
            <p className="text-sm text-muted-foreground">
              Manage your customer accounts and credit balances
            </p>
          </div>
          <Button onClick={openAddDialog} className="gap-2 shrink-0 self-start sm:self-auto">
            <Plus className="h-4 w-4" />
            Add Customer
          </Button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3 sm:gap-4">
          <Card>
            <CardContent className="p-4">
              <div className="flex items-center gap-3">
                <div className="rounded-lg bg-primary/10 p-2">
                  <Users className="h-5 w-5 text-primary" />
                </div>
                <div>
                  <p className="text-sm text-muted-foreground">Total Customers</p>
                  <p className="text-xl font-semibold">{stats.total}</p>
                </div>
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <div className="flex items-center gap-3">
                <div className="rounded-lg bg-green-500/10 p-2">
                  <UserCheck className="h-5 w-5 text-green-600" />
                </div>
                <div>
                  <p className="text-sm text-muted-foreground">Active</p>
                  <p className="text-xl font-semibold">{stats.active}</p>
                </div>
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <div className="flex items-center gap-3">
                <div className="rounded-lg bg-orange-500/10 p-2">
                  <UserX className="h-5 w-5 text-orange-600" />
                </div>
                <div>
                  <p className="text-sm text-muted-foreground">With Balance</p>
                  <p className="text-xl font-semibold">{stats.withBalance}</p>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>

        <Card>
          <CardContent className="p-4">
            <div className="flex items-center gap-3">
              <div className="relative flex-1">
                <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  placeholder="Search by name, email, or phone..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="pl-9"
                />
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="border-b bg-muted/50">
                  <th className="px-4 py-3 text-left text-sm font-medium text-muted-foreground">
                    Customer
                  </th>
                  <th className="px-4 py-3 text-left text-sm font-medium text-muted-foreground">
                    Email
                  </th>
                  <th className="px-4 py-3 text-left text-sm font-medium text-muted-foreground">
                    Phone
                  </th>
                  <th className="px-4 py-3 text-right text-sm font-medium text-muted-foreground">
                    Balance
                  </th>
                  <th className="px-4 py-3 text-center text-sm font-medium text-muted-foreground">
                    Status
                  </th>
                  <th className="px-4 py-3 text-right text-sm font-medium text-muted-foreground">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  Array.from({ length: 5 }).map((_, i) => (
                    <tr key={i} className="border-b">
                      <td colSpan={6} className="px-4 py-3">
                        <div className="h-5 animate-pulse rounded bg-muted" />
                      </td>
                    </tr>
                  ))
                ) : customers.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-12 text-center text-muted-foreground">
                      No customers found
                    </td>
                  </tr>
                ) : (
                  customers.map((customer) => (
                    <tr
                      key={customer.id}
                      className="border-b transition-colors hover:bg-muted/30"
                    >
                      <td className="px-4 py-3">
                        <div>
                          <p className="font-medium">
                            {customer.full_name}
                          </p>
                          {customer.phone && (
                            <p className="text-xs text-muted-foreground">{customer.phone}</p>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-sm text-muted-foreground">
                        {customer.email || "—"}
                      </td>
                      <td className="px-4 py-3 text-sm">{customer.phone || "—"}</td>
                      <td className="px-4 py-3 text-right text-sm font-medium">
                        {formatCurrency(Number(customer.current_balance) || 0)}
                      </td>
                      <td className="px-4 py-3 text-center">
                        <Badge
                          className={cn(
                            "border-transparent",
                            customer.is_active
                              ? "bg-green-500/10 text-green-700"
                              : "bg-red-500/10 text-red-700"
                          )}
                        >
                          {customer.is_active ? "Active" : "Inactive"}
                        </Badge>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="flex items-center justify-end gap-1">
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-8 w-8"
                            onClick={() => openEditDialog(customer)}
                          >
                            <Pencil className="h-4 w-4" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-8 w-8 text-destructive hover:text-destructive"
                            onClick={() => handleDelete(customer)}
                          >
                            <UserX className="h-4 w-4" />
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
          {totalPages > 1 && (
            <div className="flex items-center justify-between border-t px-4 py-3">
              <p className="text-sm text-muted-foreground">
                Showing {(page - 1) * ITEMS_PER_PAGE + 1}–
                {Math.min(page * ITEMS_PER_PAGE, total)} of {total}
              </p>
              <div className="flex items-center gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  disabled={page === 1}
                >
                  <ChevronLeft className="h-4 w-4" />
                </Button>
                <span className="text-sm text-muted-foreground">
                  {page} / {totalPages}
                </span>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  disabled={page === totalPages}
                >
                  <ChevronRight className="h-4 w-4" />
                </Button>
              </div>
            </div>
          )}
        </Card>
      </div>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{editingCustomer ? "Edit Customer" : "Add Customer"}</DialogTitle>
            <DialogDescription>
              {editingCustomer
                ? "Update customer details below."
                : "Enter the new customer's information."}
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-4 py-2">
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label htmlFor="full_name">Full Name *</Label>
                <Input
                  id="full_name"
                  value={form.full_name}
                  onChange={(e) => setForm({ ...form, full_name: e.target.value })}
                />
                {formErrors.full_name && (
                  <p className="text-xs text-destructive">{formErrors.full_name}</p>
                )}
              </div>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label htmlFor="email">Email</Label>
                <Input
                  id="email"
                  type="email"
                  value={form.email || ""}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                />
                {formErrors.email && (
                  <p className="text-xs text-destructive">{formErrors.email}</p>
                )}
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="phone">Phone</Label>
                <Input
                  id="phone"
                  value={form.phone || ""}
                  onChange={(e) => setForm({ ...form, phone: e.target.value })}
                />
                {formErrors.phone && (
                  <p className="text-xs text-destructive">{formErrors.phone}</p>
                )}
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="address">Address</Label>
              <Input
                id="address"
                value={form.address || ""}
                onChange={(e) => setForm({ ...form, address: e.target.value })}
              />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label htmlFor="credit_limit">Credit Limit (KES)</Label>
                <Input
                  id="credit_limit"
                  type="number"
                  min={0}
                  value={form.credit_limit}
                  onChange={(e) =>
                    setForm({ ...form, credit_limit: Number(e.target.value) || 0 })
                  }
                />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="notes">Notes</Label>
              <Textarea
                id="notes"
                rows={2}
                value={form.notes || ""}
                onChange={(e) => setForm({ ...form, notes: e.target.value })}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDialogOpen(false)} disabled={saving}>
              Cancel
            </Button>
            <Button onClick={handleSave} disabled={saving}>
              {saving ? "Saving..." : editingCustomer ? "Update" : "Add Customer"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}
