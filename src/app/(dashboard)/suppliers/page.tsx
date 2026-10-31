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
import { supplierSchema, type SupplierInput } from "@/lib/validations"
import { ITEMS_PER_PAGE } from "@/lib/constants"
import type { Supplier } from "@/types"
import {
  Search,
  Plus,
  Pencil,
  Truck,
  Handshake,
  CircleDollarSign,
  ChevronLeft,
  ChevronRight,
} from "lucide-react"
import toast from "react-hot-toast"

type RawSupplierRow = Supplier & {
  tax_number?: string | null
}

function normalizeSupplier(row: RawSupplierRow): Supplier {
  const parsedTerms = Number(row.payment_terms)
  return {
    ...row,
    pin_number: row.pin_number ?? row.tax_number ?? null,
    current_balance: Number(row.current_balance) || 0,
    payment_terms:
      row.payment_terms !== null &&
      row.payment_terms !== undefined &&
      String(row.payment_terms).trim() !== "" &&
      Number.isFinite(parsedTerms)
        ? parsedTerms
        : 30,
  }
}

function isMissingColumnError(error: { code?: string; message?: string } | null): boolean {
  if (!error) return false
  return (
    error.code === "PGRST204" ||
    error.code === "42703" ||
    Boolean(error.message && /schema cache|column .* does not exist/i.test(error.message))
  )
}

function formatPostgrestError(
  error: { code?: string; message?: string; details?: string | null; hint?: string | null },
  actionLabel: string
): string {
  if (error.code === "23505") {
    return "A supplier with this name already exists"
  }
  if (error.code === "23502") {
    return `Missing required field while trying to ${actionLabel}`
  }
  if (error.code === "42501") {
    return `You do not have permission to ${actionLabel}`
  }
  return error.message ? `Failed to ${actionLabel}: ${error.message}` : `Failed to ${actionLabel}`
}

export default function SuppliersPage() {
  const { company } = useAuth()
  const [suppliers, setSuppliers] = useState<Supplier[]>([])
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState("")
  const debouncedSearch = useDebounce(search, 300)
  const [page, setPage] = useState(1)
  const [dialogOpen, setDialogOpen] = useState(false)
  const [editingSupplier, setEditingSupplier] = useState<Supplier | null>(null)
  const [saving, setSaving] = useState(false)
  const [formErrors, setFormErrors] = useState<Record<string, string>>({})

  const [form, setForm] = useState<SupplierInput>({
    name: "",
    contact_person: "",
    email: "",
    phone: "",
    address: "",
    city: "",
    pin_number: "",
    payment_terms: 30,
    notes: "",
    is_active: true,
  })

  const supabase = createClient()

  const fetchSuppliers = useCallback(async () => {
    if (!company) return
    setLoading(true)

    let query = supabase
      .from("suppliers")
      .select("*", { count: "exact" })
      .eq("company_id", company.id)
      .is("deleted_at", null)

    if (debouncedSearch) {
      query = query.or(
        `name.ilike.%${debouncedSearch}%,contact_person.ilike.%${debouncedSearch}%,email.ilike.%${debouncedSearch}%,phone.ilike.%${debouncedSearch}%`
      )
    }

    const from = (page - 1) * ITEMS_PER_PAGE
    const { data, count, error } = await query
      .order("created_at", { ascending: false })
      .range(from, from + ITEMS_PER_PAGE - 1)

    if (error) {
      console.error("[Suppliers] Failed to load suppliers:", {
        code: error.code,
        message: error.message,
        details: error.details,
        hint: error.hint,
      })
      toast.error("Failed to load suppliers")
    } else {
      setSuppliers(((data as RawSupplierRow[]) || []).map(normalizeSupplier))
      setTotal(count || 0)
    }
    setLoading(false)
  }, [company, debouncedSearch, page])

  useEffect(() => {
    fetchSuppliers()
  }, [fetchSuppliers])

  useEffect(() => {
    setPage(1)
  }, [debouncedSearch])

  const totalPages = Math.ceil(total / ITEMS_PER_PAGE)

  function openAddDialog() {
    setEditingSupplier(null)
    setForm({
      name: "",
      contact_person: "",
      email: "",
      phone: "",
      address: "",
      city: "",
      pin_number: "",
      payment_terms: 30,
      notes: "",
      is_active: true,
    })
    setFormErrors({})
    setDialogOpen(true)
  }

  function openEditDialog(supplier: Supplier) {
    const raw = supplier as RawSupplierRow
    setEditingSupplier(supplier)
    setForm({
      name: supplier.name,
      contact_person: supplier.contact_person || "",
      email: supplier.email || "",
      phone: supplier.phone || "",
      address: supplier.address || "",
      city: supplier.city || "",
      pin_number: supplier.pin_number || raw.tax_number || "",
      payment_terms: Number.isFinite(Number(supplier.payment_terms))
        ? Number(supplier.payment_terms)
        : 30,
      notes: supplier.notes || "",
      is_active: supplier.is_active,
    })
    setFormErrors({})
    setDialogOpen(true)
  }

  async function handleSave() {
    if (!company || saving) return

    const result = supplierSchema.safeParse(form)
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

    try {
      // Prevent duplicate supplier name within the same company
      const { data: existingDupes } = await supabase
        .from("suppliers")
        .select("id, name")
        .eq("company_id", company.id)
        .is("deleted_at", null)
        .ilike("name", result.data.name)

      const duplicateMatch = (existingDupes || []).find(
        (s) =>
          s.name.trim().toLowerCase() === result.data.name.trim().toLowerCase() &&
          (!editingSupplier || s.id !== editingSupplier.id)
      )

      if (duplicateMatch) {
        setFormErrors({ name: "A supplier with this name already exists" })
        toast.error("A supplier with this name already exists")
        setSaving(false)
        return
      }

      const cleanData = {
        name: result.data.name.trim(),
        contact_person: result.data.contact_person?.trim() || null,
        email: result.data.email?.trim() || null,
        phone: result.data.phone?.trim() || null,
        address: result.data.address?.trim() || null,
        city: result.data.city?.trim() || null,
        pin_number: result.data.pin_number?.trim() || null,
        payment_terms: Number(result.data.payment_terms) || 30,
        notes: result.data.notes?.trim() || null,
        is_active: result.data.is_active ?? true,
      }

      const fullPayload = {
        ...cleanData,
        tax_number: cleanData.pin_number,
        company_id: company.id,
      }

      const baseFallbackPayload = {
        company_id: company.id,
        name: cleanData.name,
        contact_person: cleanData.contact_person,
        email: cleanData.email,
        phone: cleanData.phone,
        address: cleanData.address,
        city: cleanData.city,
        tax_number: cleanData.pin_number,
        payment_terms: String(cleanData.payment_terms),
        notes: cleanData.notes,
        is_active: cleanData.is_active,
      }

      if (editingSupplier) {
        const nowIso = new Date().toISOString()
        let { error } = await supabase
          .from("suppliers")
          .update({ ...fullPayload, updated_at: nowIso })
          .eq("id", editingSupplier.id)

        if (isMissingColumnError(error)) {
          const retry = await supabase
            .from("suppliers")
            .update({ ...baseFallbackPayload, updated_at: nowIso })
            .eq("id", editingSupplier.id)
          error = retry.error
        }

        if (error) {
          console.error("[Suppliers] Failed to update supplier:", {
            code: error.code,
            message: error.message,
            details: error.details,
            hint: error.hint,
          })
          toast.error(formatPostgrestError(error, "update supplier"))
        } else {
          toast.success("Supplier updated")
          setDialogOpen(false)
          fetchSuppliers()
        }
      } else {
        let { error } = await supabase.from("suppliers").insert({
          ...fullPayload,
          current_balance: 0,
        })

        if (isMissingColumnError(error)) {
          const retry = await supabase.from("suppliers").insert(baseFallbackPayload)
          error = retry.error
        }

        if (error) {
          console.error("[Suppliers] Failed to create supplier:", {
            code: error.code,
            message: error.message,
            details: error.details,
            hint: error.hint,
          })
          toast.error(formatPostgrestError(error, "create supplier"))
        } else {
          toast.success("Supplier added")
          setDialogOpen(false)
          fetchSuppliers()
        }
      }
    } catch (err) {
      console.error("[Suppliers] Unexpected error saving supplier:", err)
      toast.error(
        editingSupplier ? "Failed to update supplier" : "Failed to create supplier"
      )
    } finally {
      setSaving(false)
    }
  }

  async function handleDelete(supplier: Supplier) {
    if (!confirm(`Delete supplier "${supplier.name}"?`)) return

    const { error } = await supabase
      .from("suppliers")
      .update({ deleted_at: new Date().toISOString(), updated_at: new Date().toISOString() })
      .eq("id", supplier.id)

    if (error) {
      console.error("[Suppliers] Failed to delete supplier:", {
        code: error.code,
        message: error.message,
        details: error.details,
        hint: error.hint,
      })
      toast.error(formatPostgrestError(error, "delete supplier"))
    } else {
      toast.success("Supplier deleted")
      fetchSuppliers()
    }
  }

  return (
    <>
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold tracking-tight">Suppliers</h1>
            <p className="text-sm text-muted-foreground">
              Manage your supplier accounts and payment terms
            </p>
          </div>
          <Button onClick={openAddDialog} className="gap-2 shrink-0 self-start sm:self-auto">
            <Plus className="h-4 w-4" />
            Add Supplier
          </Button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3 sm:gap-4">
          <Card>
            <CardContent className="p-4">
              <div className="flex items-center gap-3">
                <div className="rounded-lg bg-primary/10 p-2">
                  <Truck className="h-5 w-5 text-primary" />
                </div>
                <div>
                  <p className="text-sm text-muted-foreground">Total Suppliers</p>
                  <p className="text-xl font-semibold">{total}</p>
                </div>
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <div className="flex items-center gap-3">
                <div className="rounded-lg bg-green-500/10 p-2">
                  <Handshake className="h-5 w-5 text-green-600" />
                </div>
                <div>
                  <p className="text-sm text-muted-foreground">Active</p>
                  <p className="text-xl font-semibold">
                    {suppliers.filter((s) => s.is_active).length}
                  </p>
                </div>
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <div className="flex items-center gap-3">
                <div className="rounded-lg bg-orange-500/10 p-2">
                  <CircleDollarSign className="h-5 w-5 text-orange-600" />
                </div>
                <div>
                  <p className="text-sm text-muted-foreground">Total Owed</p>
                  <p className="text-xl font-semibold">
                    {formatCurrency(
                      suppliers.reduce((sum, s) => sum + (Number(s.current_balance) || 0), 0)
                    )}
                  </p>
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
                  placeholder="Search by name, contact, email, or phone..."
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
                    Supplier
                  </th>
                  <th className="px-4 py-3 text-left text-sm font-medium text-muted-foreground">
                    Contact Person
                  </th>
                  <th className="px-4 py-3 text-left text-sm font-medium text-muted-foreground">
                    Phone
                  </th>
                  <th className="px-4 py-3 text-right text-sm font-medium text-muted-foreground">
                    Balance
                  </th>
                  <th className="px-4 py-3 text-center text-sm font-medium text-muted-foreground">
                    Terms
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
                      <td colSpan={7} className="px-4 py-3">
                        <div className="h-5 animate-pulse rounded bg-muted" />
                      </td>
                    </tr>
                  ))
                ) : suppliers.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-12 text-center text-muted-foreground">
                      No suppliers found
                    </td>
                  </tr>
                ) : (
                  suppliers.map((supplier) => (
                    <tr
                      key={supplier.id}
                      className="border-b transition-colors hover:bg-muted/30"
                    >
                      <td className="px-4 py-3">
                        <div>
                          <p className="font-medium">{supplier.name}</p>
                          {supplier.email && (
                            <p className="text-xs text-muted-foreground">{supplier.email}</p>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-sm">
                        {supplier.contact_person || "—"}
                      </td>
                      <td className="px-4 py-3 text-sm">{supplier.phone || "—"}</td>
                      <td className="px-4 py-3 text-right text-sm font-medium">
                        {formatCurrency(Number(supplier.current_balance) || 0)}
                      </td>
                      <td className="px-4 py-3 text-center text-sm">
                        {supplier.payment_terms ?? 30} days
                      </td>
                      <td className="px-4 py-3 text-center">
                        <Badge
                          className={cn(
                            "border-transparent",
                            supplier.is_active
                              ? "bg-green-500/10 text-green-700"
                              : "bg-red-500/10 text-red-700"
                          )}
                        >
                          {supplier.is_active ? "Active" : "Inactive"}
                        </Badge>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="flex items-center justify-end gap-1">
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-8 w-8"
                            onClick={() => openEditDialog(supplier)}
                          >
                            <Pencil className="h-4 w-4" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-8 w-8 text-destructive hover:text-destructive"
                            onClick={() => handleDelete(supplier)}
                          >
                            <Truck className="h-4 w-4" />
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
            <DialogTitle>{editingSupplier ? "Edit Supplier" : "Add Supplier"}</DialogTitle>
            <DialogDescription>
              {editingSupplier
                ? "Update supplier details below."
                : "Enter the new supplier's information."}
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-4 py-2">
            <div className="space-y-1.5">
              <Label htmlFor="name">Supplier Name *</Label>
              <Input
                id="name"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
              />
              {formErrors.name && (
                <p className="text-xs text-destructive">{formErrors.name}</p>
              )}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label htmlFor="contact_person">Contact Person</Label>
                <Input
                  id="contact_person"
                  value={form.contact_person || ""}
                  onChange={(e) => setForm({ ...form, contact_person: e.target.value })}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="payment_terms">Payment Terms (days)</Label>
                <Input
                  id="payment_terms"
                  type="number"
                  min={0}
                  value={form.payment_terms}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      payment_terms:
                        e.target.value === "" ? 0 : Math.max(0, parseInt(e.target.value, 10) || 0),
                    })
                  }
                />
                {formErrors.payment_terms && (
                  <p className="text-xs text-destructive">{formErrors.payment_terms}</p>
                )}
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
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
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label htmlFor="city">City</Label>
                <Input
                  id="city"
                  value={form.city || ""}
                  onChange={(e) => setForm({ ...form, city: e.target.value })}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="pin_number">PIN Number</Label>
                <Input
                  id="pin_number"
                  value={form.pin_number || ""}
                  onChange={(e) => setForm({ ...form, pin_number: e.target.value })}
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
              {saving ? "Saving..." : editingSupplier ? "Update" : "Add Supplier"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}
