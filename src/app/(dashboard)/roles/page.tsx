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
import type { Role } from "@/types"
import {
  Plus,
  Pencil,
  Shield,
  Search,
  Loader2,
  Lock,
  Package,
  ShoppingCart,
  Truck,
  Users,
  Receipt,
  Settings,
  CreditCard,
  BarChart3,
  FileText,
} from "lucide-react"
import toast from "react-hot-toast"
import { resolveClientErrorMessage } from "@/lib/user-messages"

interface PermissionCategory {
  key: string
  label: string
  icon: React.ElementType
  permissions: { key: string; label: string }[]
}

const PERMISSION_CATEGORIES: PermissionCategory[] = [
  {
    key: "products",
    label: "Products",
    icon: Package,
    permissions: [
      { key: "products.view", label: "View Products" },
      { key: "products.create", label: "Create Products" },
      { key: "products.edit", label: "Edit Products" },
      { key: "products.delete", label: "Delete Products" },
    ],
  },
  {
    key: "sales",
    label: "Sales",
    icon: ShoppingCart,
    permissions: [
      { key: "sales.view", label: "View Sales" },
      { key: "sales.create", label: "Create Sales" },
      { key: "sales.edit", label: "Edit Sales" },
      { key: "sales.void", label: "Void Sales" },
      { key: "sales.refund", label: "Refund Sales" },
    ],
  },
  {
    key: "purchases",
    label: "Purchases",
    icon: Truck,
    permissions: [
      { key: "purchases.view", label: "View Purchases" },
      { key: "purchases.create", label: "Create Purchases" },
      { key: "purchases.edit", label: "Edit Purchases" },
      { key: "purchases.delete", label: "Delete Purchases" },
    ],
  },
  {
    key: "customers",
    label: "Customers",
    icon: Users,
    permissions: [
      { key: "customers.view", label: "View Customers" },
      { key: "customers.create", label: "Create Customers" },
      { key: "customers.edit", label: "Edit Customers" },
      { key: "customers.delete", label: "Delete Customers" },
    ],
  },
  {
    key: "suppliers",
    label: "Suppliers",
    icon: Truck,
    permissions: [
      { key: "suppliers.view", label: "View Suppliers" },
      { key: "suppliers.create", label: "Create Suppliers" },
      { key: "suppliers.edit", label: "Edit Suppliers" },
      { key: "suppliers.delete", label: "Delete Suppliers" },
    ],
  },
  {
    key: "expenses",
    label: "Expenses",
    icon: CreditCard,
    permissions: [
      { key: "expenses.view", label: "View Expenses" },
      { key: "expenses.create", label: "Create Expenses" },
      { key: "expenses.edit", label: "Edit Expenses" },
      { key: "expenses.delete", label: "Delete Expenses" },
    ],
  },
  {
    key: "reports",
    label: "Reports",
    icon: BarChart3,
    permissions: [
      { key: "reports.view", label: "View Reports" },
      { key: "reports.export", label: "Export Reports" },
    ],
  },
  {
    key: "settings",
    label: "Settings",
    icon: Settings,
    permissions: [
      { key: "settings.view", label: "View Settings" },
      { key: "settings.edit", label: "Edit Settings" },
    ],
  },
  {
    key: "users",
    label: "Users",
    icon: Shield,
    permissions: [
      { key: "users.view", label: "View Users" },
      { key: "users.create", label: "Create Users" },
      { key: "users.edit", label: "Edit Users" },
      { key: "users.delete", label: "Delete Users" },
    ],
  },
]

interface RoleFormData {
  name: string
  description: string
  permissions: string[]
}

const initialFormData: RoleFormData = {
  name: "",
  description: "",
  permissions: [],
}

export default function RolesPage() {
  const { company } = useAuth()
  const supabase = createClient()

  const [roles, setRoles] = useState<Role[]>([])
  const [loading, setLoading] = useState(true)
  const [dialogOpen, setDialogOpen] = useState(false)
  const [editingRole, setEditingRole] = useState<Role | null>(null)
  const [formData, setFormData] = useState<RoleFormData>(initialFormData)
  const [errors, setErrors] = useState<Partial<Record<keyof RoleFormData, string>>>({})
  const [saving, setSaving] = useState(false)
  const [searchQuery, setSearchQuery] = useState("")

  const fetchRoles = useCallback(async () => {
    if (!company) return
    setLoading(true)
    const { data, error } = await supabase
      .from("roles")
      .select("*")
      .eq("company_id", company.id)
      .is("deleted_at", null)
      .order("created_at", { ascending: true })

    if (error) {
      toast.error("Failed to load roles")
    } else {
      setRoles(data || [])
    }
    setLoading(false)
  }, [company, supabase])

  useEffect(() => {
    fetchRoles()
  }, [fetchRoles])

  const filteredRoles = roles.filter(
    (r) =>
      r.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (r.description && r.description.toLowerCase().includes(searchQuery.toLowerCase()))
  )

  const getPermissions = (role: Role): string[] => {
    if (Array.isArray(role.permissions)) return role.permissions as string[]
    return []
  }

  const getPermissionCount = (role: Role): number => {
    return getPermissions(role).length
  }

  const isAllSelected = (category: PermissionCategory): boolean => {
    return category.permissions.every((p) => formData.permissions.includes(p.key))
  }

  const isSomeSelected = (category: PermissionCategory): boolean => {
    return category.permissions.some((p) => formData.permissions.includes(p.key))
  }

  const toggleCategory = (category: PermissionCategory) => {
    const allKeys = category.permissions.map((p) => p.key)
    if (isAllSelected(category)) {
      setFormData({
        ...formData,
        permissions: formData.permissions.filter((p) => !allKeys.includes(p)),
      })
    } else {
      const newPermissions = new Set(formData.permissions)
      allKeys.forEach((key) => newPermissions.add(key))
      setFormData({ ...formData, permissions: Array.from(newPermissions) })
    }
  }

  const togglePermission = (key: string) => {
    if (formData.permissions.includes(key)) {
      setFormData({
        ...formData,
        permissions: formData.permissions.filter((p) => p !== key),
      })
    } else {
      setFormData({
        ...formData,
        permissions: [...formData.permissions, key],
      })
    }
  }

  const validateForm = (): boolean => {
    const newErrors: Partial<Record<keyof RoleFormData, string>> = {}

    if (!formData.name.trim()) newErrors.name = "Role name is required"
    if (
      editingRole === null &&
      roles.some((r) => r.name.toLowerCase() === formData.name.trim().toLowerCase())
    ) {
      newErrors.name = "Role name already exists"
    }
    if (formData.permissions.length === 0) {
      newErrors.permissions = "Select at least one permission"
    }

    setErrors(newErrors)
    return Object.keys(newErrors).length === 0
  }

  const openAddDialog = () => {
    setEditingRole(null)
    setFormData(initialFormData)
    setErrors({})
    setDialogOpen(true)
  }

  const openEditDialog = (role: Role) => {
    setEditingRole(role)
    setFormData({
      name: role.name,
      description: role.description || "",
      permissions: getPermissions(role),
    })
    setErrors({})
    setDialogOpen(true)
  }

  const handleSave = async () => {
    if (!validateForm() || !company) return
    setSaving(true)

    try {
      if (editingRole) {
        const { error } = await supabase
          .from("roles")
          .update({
            name: formData.name.trim(),
            description: formData.description.trim() || null,
            permissions: formData.permissions,
            updated_at: new Date().toISOString(),
          })
          .eq("id", editingRole.id)

        if (error) throw error
        toast.success("Role updated successfully")
      } else {
        const { error } = await supabase.from("roles").insert({
          company_id: company.id,
          name: formData.name.trim(),
          description: formData.description.trim() || null,
          permissions: formData.permissions,
          is_system: false,
        })

        if (error) throw error
        toast.success("Role created successfully")
      }

      setDialogOpen(false)
      fetchRoles()
    } catch (error) {
      toast.error(resolveClientErrorMessage(error, "ROLE_SAVE_FAILED"))
    } finally {
      setSaving(false)
    }
  }

  const deleteRole = async (role: Role) => {
    if (role.is_system) {
      toast.error("Cannot delete system roles")
      return
    }

    const confirmed = window.confirm(`Delete role "${role.name}"? This cannot be undone.`)
    if (!confirmed) return

    const { error } = await supabase
      .from("roles")
      .update({ deleted_at: new Date().toISOString() })
      .eq("id", role.id)

    if (error) {
      toast.error("Failed to delete role")
    } else {
      toast.success("Role deleted")
      fetchRoles()
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Roles</h1>
          <p className="text-sm text-muted-foreground">
            Define roles and permission sets for your team
          </p>
        </div>
        <Button onClick={openAddDialog} className="gap-2 shrink-0 self-start sm:self-auto">
          <Plus className="h-4 w-4" />
          Add Role
        </Button>
      </div>

      <Card>
        <CardHeader className="pb-3">
          <div className="flex items-center gap-4">
            <div className="relative flex-1 max-w-sm">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                placeholder="Search roles..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-9"
              />
            </div>
            <Badge className="bg-secondary text-secondary-foreground">
              {filteredRoles.length} {filteredRoles.length === 1 ? "role" : "roles"}
            </Badge>
          </div>
        </CardHeader>
        <CardContent>
          {loading ? (
            <div className="flex items-center justify-center py-12">
              <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
            </div>
          ) : filteredRoles.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-12 text-center">
              <Shield className="h-12 w-12 text-muted-foreground/50 mb-3" />
              <p className="text-sm font-medium text-muted-foreground">
                {searchQuery ? "No roles match your search" : "No roles yet"}
              </p>
              {!searchQuery && (
                <Button variant="outline" size="sm" className="mt-3" onClick={openAddDialog}>
                  <Plus className="mr-2 h-4 w-4" />
                  Create your first role
                </Button>
              )}
            </div>
          ) : (
            <div className="space-y-3">
              {filteredRoles.map((role) => {
                const permissions = getPermissions(role)
                const groupedPermissions = PERMISSION_CATEGORIES.filter((cat) =>
                  cat.permissions.some((p) => permissions.includes(p.key))
                )

                return (
                  <div
                    key={role.id}
                    className="group flex items-start justify-between rounded-xl border p-4 transition-colors hover:bg-muted/50"
                  >
                    <div className="space-y-2 flex-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-muted shrink-0">
                          <Lock className="h-4 w-4 text-muted-foreground" />
                        </div>
                        <h3 className="font-medium">{role.name}</h3>
                        {role.is_system && (
                          <Badge className="bg-secondary text-secondary-foreground text-[10px]">
                            System
                          </Badge>
                        )}
                      </div>
                      {role.description && (
                        <p className="text-sm text-muted-foreground pl-10">
                          {role.description}
                        </p>
                      )}
                      <div className="pl-10 flex flex-wrap gap-1.5">
                        {groupedPermissions.length === 0 ? (
                          <Badge className="border text-xs text-muted-foreground">
                            No permissions
                          </Badge>
                        ) : (
                          groupedPermissions.map((cat) => {
                            const count = cat.permissions.filter((p) =>
                              permissions.includes(p.key)
                            ).length
                            const Icon = cat.icon
                            return (
                              <Badge
                                key={cat.key}
                                className="bg-secondary text-secondary-foreground text-xs gap-1"
                              >
                                <Icon className="h-3 w-3" />
                                {cat.label}
                                {count < cat.permissions.length && ` (${count}/${cat.permissions.length})`}
                              </Badge>
                            )
                          })
                        )}
                      </div>
                    </div>
                    <div className="flex items-center gap-1 shrink-0 ml-4">
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8 opacity-0 group-hover:opacity-100 transition-opacity"
                        onClick={() => openEditDialog(role)}
                      >
                        <Pencil className="h-4 w-4" />
                      </Button>
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </CardContent>
      </Card>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="sm:max-w-2xl max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{editingRole ? "Edit Role" : "Add Role"}</DialogTitle>
            <DialogDescription>
              {editingRole
                ? "Update role details and permissions."
                : "Define a new role with specific permissions."}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-2">
            <div className="space-y-2">
              <Label htmlFor="role_name">
                Role Name <span className="text-destructive">*</span>
              </Label>
              <Input
                id="role_name"
                placeholder="e.g. Store Manager"
                value={formData.name}
                onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                className={cn(errors.name && "border-destructive")}
              />
              {errors.name && (
                <p className="text-xs text-destructive">{errors.name}</p>
              )}
            </div>

            <div className="space-y-2">
              <Label htmlFor="role_description">Description</Label>
              <Textarea
                id="role_description"
                placeholder="Brief description of this role..."
                value={formData.description}
                onChange={(e) =>
                  setFormData({ ...formData, description: e.target.value })
                }
                rows={2}
              />
            </div>

            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <Label>
                  Permissions <span className="text-destructive">*</span>
                </Label>
                <Badge className="bg-secondary text-secondary-foreground text-xs">
                  {formData.permissions.length} selected
                </Badge>
              </div>
              {errors.permissions && (
                <p className="text-xs text-destructive">{errors.permissions}</p>
              )}

              <div className="space-y-4 rounded-xl border p-4">
                {PERMISSION_CATEGORIES.map((category) => {
                  const Icon = category.icon
                  return (
                    <div key={category.key} className="space-y-2">
                      <div className="flex items-center gap-2">
                        <Switch
                          checked={isAllSelected(category)}
                          onCheckedChange={() => toggleCategory(category)}
                          className={cn(
                            isSomeSelected(category) && !isAllSelected(category) && "opacity-60"
                          )}
                        />
                        <Icon className="h-4 w-4 text-muted-foreground" />
                        <span className="text-sm font-medium">{category.label}</span>
                        <span className="text-xs text-muted-foreground">
                          {category.permissions.filter((p) => formData.permissions.includes(p.key)).length}/
                          {category.permissions.length}
                        </span>
                      </div>
                      <div className="grid grid-cols-2 gap-1 pl-10">
                        {category.permissions.map((perm) => (
                          <label
                            key={perm.key}
                            className={cn(
                              "flex items-center gap-2 rounded-lg px-2 py-1.5 text-sm cursor-pointer transition-colors hover:bg-muted",
                              formData.permissions.includes(perm.key) && "bg-muted"
                            )}
                          >
                            <input
                              type="checkbox"
                              checked={formData.permissions.includes(perm.key)}
                              onChange={() => togglePermission(perm.key)}
                              className="h-3.5 w-3.5 rounded border-gray-300"
                            />
                            <span className="text-muted-foreground text-xs">{perm.label}</span>
                          </label>
                        ))}
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setDialogOpen(false)}>
              Cancel
            </Button>
            <Button onClick={handleSave} disabled={saving}>
              {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              {editingRole ? "Save Changes" : "Create Role"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
