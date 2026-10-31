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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { formatCurrency, formatDate } from "@/lib/utils"
import { expenseSchema, type ExpenseInput } from "@/lib/validations"
import { ITEMS_PER_PAGE, EXPENSE_CATEGORIES } from "@/lib/constants"
import type { Expense } from "@/types"
import {
  Search,
  Plus,
  Pencil,
  CreditCard,
  Receipt,
  TrendingUp,
  ChevronLeft,
  ChevronRight,
  Calendar,
} from "lucide-react"
import toast from "react-hot-toast"

function isMissingColumnError(error: { code?: string; message?: string } | null): boolean {
  if (!error) return false
  return (
    error.code === "PGRST204" ||
    error.code === "42703" ||
    Boolean(error.message && /schema cache|column .* does not exist/i.test(error.message))
  )
}

export default function ExpensesPage() {
  const { user, company, branch } = useAuth()
  const [expenses, setExpenses] = useState<Expense[]>([])
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState("")
  const debouncedSearch = useDebounce(search, 300)
  const [categoryFilter, setCategoryFilter] = useState("all")
  const [page, setPage] = useState(1)
  const [dialogOpen, setDialogOpen] = useState(false)
  const [editingExpense, setEditingExpense] = useState<Expense | null>(null)
  const [saving, setSaving] = useState(false)
  const [formErrors, setFormErrors] = useState<Record<string, string>>({})

  const [form, setForm] = useState<ExpenseInput>({
    category: "",
    description: "",
    amount: 0,
    expense_date: new Date().toISOString().split("T")[0],
    receipt_url: "",
    notes: "",
  })

  const supabase = createClient()

  const fetchExpenses = useCallback(async () => {
    if (!company || !branch) return
    setLoading(true)

    const buildQuery = (includeNotesInSearch: boolean) => {
      let q = supabase
        .from("expenses")
        .select("*", { count: "exact" })
        .eq("company_id", company.id)
        .eq("branch_id", branch.id)
        .is("deleted_at", null)

      if (debouncedSearch) {
        q = q.or(
          includeNotesInSearch
            ? `description.ilike.%${debouncedSearch}%,category.ilike.%${debouncedSearch}%,notes.ilike.%${debouncedSearch}%`
            : `description.ilike.%${debouncedSearch}%,category.ilike.%${debouncedSearch}%`
        )
      }

      if (categoryFilter !== "all") {
        q = q.eq("category", categoryFilter)
      }

      return q
    }

    const from = (page - 1) * ITEMS_PER_PAGE
    let { data, count, error } = await buildQuery(true)
      .order("expense_date", { ascending: false })
      .range(from, from + ITEMS_PER_PAGE - 1)

    if (debouncedSearch && isMissingColumnError(error)) {
      const retry = await buildQuery(false)
        .order("expense_date", { ascending: false })
        .range(from, from + ITEMS_PER_PAGE - 1)
      data = retry.data
      count = retry.count
      error = retry.error
    }

    if (error) {
      console.error("[Expenses] Failed to load expenses:", {
        code: error.code,
        message: error.message,
        details: error.details,
        hint: error.hint,
      })
      toast.error("Failed to load expenses")
    } else {
      setExpenses(data || [])
      setTotal(count || 0)
    }
    setLoading(false)
  }, [company, branch, debouncedSearch, categoryFilter, page])

  useEffect(() => {
    fetchExpenses()
  }, [fetchExpenses])

  useEffect(() => {
    setPage(1)
  }, [debouncedSearch, categoryFilter])

  const totalPages = Math.ceil(total / ITEMS_PER_PAGE)

  const totalAmount = expenses.reduce((sum, e) => sum + (Number(e.amount) || 0), 0)

  function openAddDialog() {
    setEditingExpense(null)
    setForm({
      category: "",
      description: "",
      amount: 0,
      expense_date: new Date().toISOString().split("T")[0],
      receipt_url: "",
      notes: "",
    })
    setFormErrors({})
    setDialogOpen(true)
  }

  function openEditDialog(expense: Expense) {
    setEditingExpense(expense)
    setForm({
      category: expense.category,
      description: expense.description,
      amount: Number(expense.amount) || 0,
      expense_date: expense.expense_date,
      receipt_url: expense.receipt_url || "",
      notes: expense.notes || "",
    })
    setFormErrors({})
    setDialogOpen(true)
  }

  async function handleSave() {
    if (!company || !branch || saving) return

    const result = expenseSchema.safeParse(form)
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

    const cleanData = {
      category: result.data.category.trim(),
      description: result.data.description.trim(),
      amount: Number(result.data.amount),
      expense_date: result.data.expense_date,
      notes: result.data.notes?.trim() || null,
      receipt_url: result.data.receipt_url?.trim() || null,
    }

    const payload = {
      ...cleanData,
      company_id: company.id,
      branch_id: branch.id,
      ...(user?.id ? { user_id: user.id } : {}),
    }

    const { notes: _omitNotes, ...fallbackPayload } = payload
    void _omitNotes

    if (editingExpense) {
      const nowIso = new Date().toISOString()
      let { error } = await supabase
        .from("expenses")
        .update({ ...payload, updated_at: nowIso })
        .eq("id", editingExpense.id)

      if (isMissingColumnError(error)) {
        const retry = await supabase
          .from("expenses")
          .update({ ...fallbackPayload, updated_at: nowIso })
          .eq("id", editingExpense.id)
        error = retry.error
      }

      if (error) {
        console.error("[Expenses] Failed to update expense:", {
          code: error.code,
          message: error.message,
          details: error.details,
          hint: error.hint,
        })
        toast.error(
          error.message ? `Failed to update expense: ${error.message}` : "Failed to update expense"
        )
      } else {
        toast.success("Expense updated")
        setDialogOpen(false)
        fetchExpenses()
      }
    } else {
      let { error } = await supabase.from("expenses").insert(payload)

      if (isMissingColumnError(error)) {
        const retry = await supabase.from("expenses").insert(fallbackPayload)
        error = retry.error
      }

      if (error) {
        console.error("[Expenses] Failed to create expense:", {
          code: error.code,
          message: error.message,
          details: error.details,
          hint: error.hint,
        })
        toast.error(
          error.message ? `Failed to create expense: ${error.message}` : "Failed to create expense"
        )
      } else {
        toast.success("Expense recorded")
        setDialogOpen(false)
        fetchExpenses()
      }
    }
    setSaving(false)
  }

  async function handleDelete(expense: Expense) {
    if (!confirm(`Delete expense "${expense.description}"?`)) return

    const { error } = await supabase
      .from("expenses")
      .update({ deleted_at: new Date().toISOString(), updated_at: new Date().toISOString() })
      .eq("id", expense.id)

    if (error) {
      console.error("[Expenses] Failed to delete expense:", {
        code: error.code,
        message: error.message,
        details: error.details,
        hint: error.hint,
      })
      toast.error(
        error.message ? `Failed to delete expense: ${error.message}` : "Failed to delete expense"
      )
    } else {
      toast.success("Expense deleted")
      fetchExpenses()
    }
  }

  return (
    <>
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold tracking-tight">Expenses</h1>
            <p className="text-sm text-muted-foreground">
              Track and manage your business expenses
            </p>
          </div>
          <Button onClick={openAddDialog} className="gap-2 shrink-0 self-start sm:self-auto">
            <Plus className="h-4 w-4" />
            Add Expense
          </Button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3 sm:gap-4">
          <Card>
            <CardContent className="p-4">
              <div className="flex items-center gap-3">
                <div className="rounded-lg bg-primary/10 p-2">
                  <CreditCard className="h-5 w-5 text-primary" />
                </div>
                <div>
                  <p className="text-sm text-muted-foreground">Total Expenses</p>
                  <p className="text-xl font-semibold">{formatCurrency(totalAmount)}</p>
                </div>
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <div className="flex items-center gap-3">
                <div className="rounded-lg bg-blue-500/10 p-2">
                  <Receipt className="h-5 w-5 text-blue-600" />
                </div>
                <div>
                  <p className="text-sm text-muted-foreground">Transactions</p>
                  <p className="text-xl font-semibold">{total}</p>
                </div>
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <div className="flex items-center gap-3">
                <div className="rounded-lg bg-green-500/10 p-2">
                  <TrendingUp className="h-5 w-5 text-green-600" />
                </div>
                <div>
                  <p className="text-sm text-muted-foreground">Categories Used</p>
                  <p className="text-xl font-semibold">
                    {new Set(expenses.map((e) => e.category)).size}
                  </p>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>

        <Card>
          <CardContent className="p-4">
            <div className="flex flex-col sm:flex-row sm:items-center gap-3">
              <div className="relative flex-1">
                <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  placeholder="Search by description, category, or notes..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="pl-9"
                />
              </div>
              <Select value={categoryFilter} onValueChange={setCategoryFilter}>
                <SelectTrigger className="w-full sm:w-[180px]">
                  <SelectValue placeholder="All Categories" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Categories</SelectItem>
                  {EXPENSE_CATEGORIES.map((cat) => (
                    <SelectItem key={cat} value={cat}>
                      {cat}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </CardContent>
        </Card>

        <Card>
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="border-b bg-muted/50">
                  <th className="px-4 py-3 text-left text-sm font-medium text-muted-foreground">
                    Date
                  </th>
                  <th className="px-4 py-3 text-left text-sm font-medium text-muted-foreground">
                    Category
                  </th>
                  <th className="px-4 py-3 text-left text-sm font-medium text-muted-foreground">
                    Description
                  </th>
                  <th className="px-4 py-3 text-right text-sm font-medium text-muted-foreground">
                    Amount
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
                      <td colSpan={5} className="px-4 py-3">
                        <div className="h-5 animate-pulse rounded bg-muted" />
                      </td>
                    </tr>
                  ))
                ) : expenses.length === 0 ? (
                  <tr>
                    <td
                      colSpan={5}
                      className="px-4 py-12 text-center text-muted-foreground"
                    >
                      No expenses found
                    </td>
                  </tr>
                ) : (
                  expenses.map((expense) => (
                    <tr
                      key={expense.id}
                      className="border-b transition-colors hover:bg-muted/30"
                    >
                      <td className="px-4 py-3 text-sm">
                        <div className="flex items-center gap-2">
                          <Calendar className="h-3.5 w-3.5 text-muted-foreground" />
                          {formatDate(expense.expense_date)}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <Badge className="font-normal">
                          {expense.category}
                        </Badge>
                      </td>
                      <td className="px-4 py-3">
                        <div>
                          <p className="text-sm font-medium">{expense.description}</p>
                          {expense.notes && (
                            <p className="text-xs text-muted-foreground">
                              {expense.notes}
                            </p>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-right text-sm font-semibold">
                        {formatCurrency(Number(expense.amount) || 0)}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="flex items-center justify-end gap-1">
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-8 w-8"
                            onClick={() => openEditDialog(expense)}
                          >
                            <Pencil className="h-4 w-4" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-8 w-8 text-destructive hover:text-destructive"
                            onClick={() => handleDelete(expense)}
                          >
                            <CreditCard className="h-4 w-4" />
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
            <DialogTitle>
              {editingExpense ? "Edit Expense" : "Record Expense"}
            </DialogTitle>
            <DialogDescription>
              {editingExpense
                ? "Update the expense details below."
                : "Enter the expense information."}
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-4 py-2">
            <div className="space-y-1.5">
              <Label>Category *</Label>
              <Select
                value={form.category}
                onValueChange={(v) => setForm({ ...form, category: v })}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Select category" />
                </SelectTrigger>
                <SelectContent>
                  {EXPENSE_CATEGORIES.map((cat) => (
                    <SelectItem key={cat} value={cat}>
                      {cat}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {formErrors.category && (
                <p className="text-xs text-destructive">{formErrors.category}</p>
              )}
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="description">Description *</Label>
              <Input
                id="description"
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
              />
              {formErrors.description && (
                <p className="text-xs text-destructive">{formErrors.description}</p>
              )}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label htmlFor="amount">Amount (KES) *</Label>
                <Input
                  id="amount"
                  type="number"
                  min={0}
                  step={0.01}
                  value={form.amount || ""}
                  onChange={(e) =>
                    setForm({ ...form, amount: Number(e.target.value) || 0 })
                  }
                />
                {formErrors.amount && (
                  <p className="text-xs text-destructive">{formErrors.amount}</p>
                )}
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="expense_date">Date *</Label>
                <Input
                  id="expense_date"
                  type="date"
                  value={form.expense_date}
                  onChange={(e) =>
                    setForm({ ...form, expense_date: e.target.value })
                  }
                />
                {formErrors.expense_date && (
                  <p className="text-xs text-destructive">{formErrors.expense_date}</p>
                )}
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
              {saving ? "Saving..." : editingExpense ? "Update" : "Record Expense"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}
