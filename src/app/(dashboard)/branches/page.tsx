"use client"

import { useEffect, useState, useCallback } from "react"
import { createClient } from "@/lib/supabase/client"
import { useAuth } from "@/hooks/use-auth"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Badge } from "@/components/ui/badge"
import { Card, CardContent, CardHeader } from "@/components/ui/card"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Textarea } from "@/components/ui/textarea"
import { Switch } from "@/components/ui/switch"
import { cn } from "@/lib/utils"
import type { Branch } from "@/types"
import {
  Plus,
  Pencil,
  Building2,
  Search,
  MapPin,
  Phone,
  Loader2,
} from "lucide-react"
import toast from "react-hot-toast"

interface BranchFormData {
  name: string
  code: string
  phone: string
  address: string
  city: string
}

const initialFormData: BranchFormData = {
  name: "",
  code: "",
  phone: "",
  address: "",
  city: "",
}

type RawBranchRow = Branch & {
  is_main?: boolean | null
}

function normalizeBranch(row: RawBranchRow): Branch {
  return {
    ...row,
    code: row.code || "",
    is_default: Boolean(row.is_default ?? row.is_main),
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

export default function BranchesPage() {
  const { company } = useAuth()
  const supabase = createClient()

  const [branches, setBranches] = useState<Branch[]>([])
  const [loading, setLoading] = useState(true)
  const [dialogOpen, setDialogOpen] = useState(false)
  const [editingBranch, setEditingBranch] = useState<Branch | null>(null)
  const [formData, setFormData] = useState<BranchFormData>(initialFormData)
  const [errors, setErrors] = useState<Partial<Record<keyof BranchFormData, string>>>({})
  const [saving, setSaving] = useState(false)
  const [searchQuery, setSearchQuery] = useState("")

  const fetchBranches = useCallback(async () => {
    if (!company) return
    setLoading(true)
    const { data, error } = await supabase
      .from("branches")
      .select("*")
      .eq("company_id", company.id)
      .is("deleted_at", null)
      .order("created_at", { ascending: true })

    if (error) {
      console.error("[Branches] Failed to load branches:", {
        code: error.code,
        message: error.message,
        details: error.details,
        hint: error.hint,
      })
      toast.error("Failed to load branches")
    } else {
      setBranches(((data as RawBranchRow[]) || []).map(normalizeBranch))
    }
    setLoading(false)
  }, [company, supabase])

  useEffect(() => {
    fetchBranches()
  }, [fetchBranches])

  const filteredBranches = branches.filter(
    (b) =>
      b.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (b.code || "").toLowerCase().includes(searchQuery.toLowerCase()) ||
      (b.city && b.city.toLowerCase().includes(searchQuery.toLowerCase()))
  )

  const validateForm = (): boolean => {
    const newErrors: Partial<Record<keyof BranchFormData, string>> = {}

    if (!formData.name.trim()) newErrors.name = "Branch name is required"
    if (!formData.code.trim()) newErrors.code = "Branch code is required"
    if (
      editingBranch === null &&
      branches.some(
        (b) => (b.code || "").toLowerCase() === formData.code.trim().toLowerCase()
      )
    ) {
      newErrors.code = "Branch code already exists"
    }

    setErrors(newErrors)
    return Object.keys(newErrors).length === 0
  }

  const openAddDialog = () => {
    setEditingBranch(null)
    setFormData(initialFormData)
    setErrors({})
    setDialogOpen(true)
  }

  const openEditDialog = (branch: Branch) => {
    setEditingBranch(branch)
    setFormData({
      name: branch.name,
      code: branch.code || "",
      phone: branch.phone || "",
      address: branch.address || "",
      city: branch.city || "",
    })
    setErrors({})
    setDialogOpen(true)
  }

  const handleSave = async () => {
    if (!validateForm() || !company || saving) return
    setSaving(true)

    try {
      const nowIso = new Date().toISOString()
      if (editingBranch) {
        let { error } = await supabase
          .from("branches")
          .update({
            name: formData.name.trim(),
            code: formData.code.trim().toUpperCase(),
            phone: formData.phone.trim() || null,
            address: formData.address.trim() || null,
            city: formData.city.trim() || null,
            updated_at: nowIso,
          })
          .eq("id", editingBranch.id)

        if (isMissingColumnError(error)) {
          const retry = await supabase
            .from("branches")
            .update({
              name: formData.name.trim(),
              phone: formData.phone.trim() || null,
              address: formData.address.trim() || null,
              city: formData.city.trim() || null,
              updated_at: nowIso,
            })
            .eq("id", editingBranch.id)
          error = retry.error
        }

        if (error) {
          console.error("[Branches] Failed to update branch:", {
            code: error.code,
            message: error.message,
            details: error.details,
            hint: error.hint,
          })
          throw error
        }
        toast.success("Branch updated successfully")
      } else {
        const isFirstBranch = branches.length === 0
        let { error } = await supabase.from("branches").insert({
          company_id: company.id,
          name: formData.name.trim(),
          code: formData.code.trim().toUpperCase(),
          phone: formData.phone.trim() || null,
          address: formData.address.trim() || null,
          city: formData.city.trim() || null,
          is_active: true,
          is_default: isFirstBranch,
          is_main: isFirstBranch,
        })

        if (isMissingColumnError(error)) {
          const retry = await supabase.from("branches").insert({
            company_id: company.id,
            name: formData.name.trim(),
            phone: formData.phone.trim() || null,
            address: formData.address.trim() || null,
            city: formData.city.trim() || null,
            is_active: true,
            is_main: isFirstBranch,
          })
          error = retry.error
        }

        if (error) {
          console.error("[Branches] Failed to create branch:", {
            code: error.code,
            message: error.message,
            details: error.details,
            hint: error.hint,
          })
          throw error
        }
        toast.success("Branch created successfully")
      }

      setDialogOpen(false)
      fetchBranches()
    } catch (error) {
      const msg =
        error && typeof error === "object" && "message" in error && typeof error.message === "string"
          ? error.message
          : "Failed to save branch"
      toast.error(msg)
    } finally {
      setSaving(false)
    }
  }

  const toggleActive = async (branch: Branch) => {
    if (branch.is_default && branch.is_active) {
      toast.error("Cannot deactivate the default branch")
      return
    }

    const { error } = await supabase
      .from("branches")
      .update({ is_active: !branch.is_active, updated_at: new Date().toISOString() })
      .eq("id", branch.id)

    if (error) {
      console.error("[Branches] Failed to toggle branch status:", {
        code: error.code,
        message: error.message,
        details: error.details,
        hint: error.hint,
      })
      toast.error("Failed to update branch status")
    } else {
      toast.success(`Branch ${branch.is_active ? "deactivated" : "activated"}`)
      fetchBranches()
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Branches</h1>
          <p className="text-sm text-muted-foreground">
            Manage your business locations
          </p>
        </div>
        <Button onClick={openAddDialog} className="gap-2 shrink-0 self-start sm:self-auto">
          <Plus className="h-4 w-4" />
          Add Branch
        </Button>
      </div>

      <Card>
        <CardHeader className="pb-3">
          <div className="flex items-center gap-4">
            <div className="relative flex-1 max-w-sm">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                placeholder="Search branches..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-9"
              />
            </div>
            <Badge className="bg-secondary text-secondary-foreground">
              {filteredBranches.length} {filteredBranches.length === 1 ? "branch" : "branches"}
            </Badge>
          </div>
        </CardHeader>
        <CardContent>
          {loading ? (
            <div className="flex items-center justify-center py-12">
              <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
            </div>
          ) : filteredBranches.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-12 text-center">
              <Building2 className="h-12 w-12 text-muted-foreground/50 mb-3" />
              <p className="text-sm font-medium text-muted-foreground">
                {searchQuery ? "No branches match your search" : "No branches yet"}
              </p>
              {!searchQuery && (
                <Button variant="outline" size="sm" className="mt-3" onClick={openAddDialog}>
                  <Plus className="mr-2 h-4 w-4" />
                  Add your first branch
                </Button>
              )}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead>
                  <tr className="border-b text-left">
                    <th className="pb-3 text-xs font-medium text-muted-foreground uppercase tracking-wider">
                      Branch
                    </th>
                    <th className="pb-3 text-xs font-medium text-muted-foreground uppercase tracking-wider">
                      Code
                    </th>
                    <th className="pb-3 text-xs font-medium text-muted-foreground uppercase tracking-wider">
                      Contact
                    </th>
                    <th className="pb-3 text-xs font-medium text-muted-foreground uppercase tracking-wider">
                      City
                    </th>
                    <th className="pb-3 text-xs font-medium text-muted-foreground uppercase tracking-wider">
                      Status
                    </th>
                    <th className="pb-3 text-xs font-medium text-muted-foreground uppercase tracking-wider text-right">
                      Actions
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {filteredBranches.map((branch) => (
                    <tr key={branch.id} className="group">
                      <td className="py-3.5">
                        <div className="flex items-center gap-3">
                          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-muted">
                            <Building2 className="h-4 w-4 text-muted-foreground" />
                          </div>
                          <div>
                            <p className="font-medium">{branch.name}</p>
                            {branch.is_default && (
                              <Badge className="bg-secondary text-secondary-foreground text-[10px] mt-0.5">
                                Default
                              </Badge>
                            )}
                          </div>
                        </div>
                      </td>
                      <td className="py-3.5">
                        <code className="text-xs bg-muted px-1.5 py-0.5 rounded">
                          {branch.code || "MAIN"}
                        </code>
                      </td>
                      <td className="py-3.5">
                        {branch.phone ? (
                          <div className="flex items-center gap-1.5 text-sm text-muted-foreground">
                            <Phone className="h-3.5 w-3.5" />
                            {branch.phone}
                          </div>
                        ) : (
                          <span className="text-sm text-muted-foreground/50">—</span>
                        )}
                      </td>
                      <td className="py-3.5">
                        {branch.city ? (
                          <div className="flex items-center gap-1.5 text-sm text-muted-foreground">
                            <MapPin className="h-3.5 w-3.5" />
                            {branch.city}
                          </div>
                        ) : (
                          <span className="text-sm text-muted-foreground/50">—</span>
                        )}
                      </td>
                      <td className="py-3.5">
                        <Switch
                          checked={branch.is_active}
                          onCheckedChange={() => toggleActive(branch)}
                          disabled={branch.is_default}
                        />
                      </td>
                      <td className="py-3.5 text-right">
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8 opacity-0 group-hover:opacity-100 transition-opacity"
                          onClick={() => openEditDialog(branch)}
                        >
                          <Pencil className="h-4 w-4" />
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{editingBranch ? "Edit Branch" : "Add Branch"}</DialogTitle>
            <DialogDescription>
              {editingBranch
                ? "Update branch details below."
                : "Create a new business location."}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-2">
            <div className="space-y-2">
              <Label htmlFor="name">
                Branch Name <span className="text-destructive">*</span>
              </Label>
              <Input
                id="name"
                placeholder="e.g. Nairobi Central"
                value={formData.name}
                onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                className={cn(errors.name && "border-destructive")}
              />
              {errors.name && (
                <p className="text-xs text-destructive">{errors.name}</p>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="code">
                  Branch Code <span className="text-destructive">*</span>
                </Label>
                <Input
                  id="code"
                  placeholder="e.g. NBI"
                  value={formData.code}
                  onChange={(e) => setFormData({ ...formData, code: e.target.value })}
                  className={cn(errors.code && "border-destructive")}
                />
                {errors.code && (
                  <p className="text-xs text-destructive">{errors.code}</p>
                )}
              </div>
              <div className="space-y-2">
                <Label htmlFor="phone">Phone</Label>
                <Input
                  id="phone"
                  placeholder="e.g. +254 712 345 678"
                  value={formData.phone}
                  onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                />
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="city">City</Label>
              <Input
                id="city"
                placeholder="e.g. Nairobi"
                value={formData.city}
                onChange={(e) => setFormData({ ...formData, city: e.target.value })}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="address">Address</Label>
              <Textarea
                id="address"
                placeholder="Full address..."
                value={formData.address}
                onChange={(e) => setFormData({ ...formData, address: e.target.value })}
                rows={3}
              />
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setDialogOpen(false)} disabled={saving}>
              Cancel
            </Button>
            <Button onClick={handleSave} disabled={saving}>
              {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              {editingBranch ? "Save Changes" : "Create Branch"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
