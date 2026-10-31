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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Switch } from "@/components/ui/switch"
import { cn } from "@/lib/utils"
import { formatDate } from "@/lib/utils"
import { USER_ROLES } from "@/lib/constants"
import type { User, Branch } from "@/types"
import {
  Plus,
  Pencil,
  UserCog,
  Search,
  Mail,
  Loader2,
} from "lucide-react"
import toast from "react-hot-toast"
import { resolveClientErrorMessage } from "@/lib/user-messages"

interface UserFormData {
  first_name: string
  last_name: string
  email: string
  phone: string
  role: User["role"]
  branch_id: string
  password: string
  confirm_password: string
}

const initialFormData: UserFormData = {
  first_name: "",
  last_name: "",
  email: "",
  phone: "",
  role: "cashier",
  branch_id: "",
  password: "",
  confirm_password: "",
}

const ROLE_BADGE_STYLES: Record<string, string> = {
  owner: "bg-purple-100 text-purple-700 border-purple-200",
  admin: "bg-blue-100 text-blue-700 border-blue-200",
  manager: "bg-amber-100 text-amber-700 border-amber-200",
  cashier: "bg-green-100 text-green-700 border-green-200",
  viewer: "bg-gray-100 text-gray-700 border-gray-200",
}

export default function UsersPage() {
  const { company } = useAuth()
  const supabase = createClient()

  const [users, setUsers] = useState<User[]>([])
  const [branches, setBranches] = useState<Branch[]>([])
  const [loading, setLoading] = useState(true)
  const [dialogOpen, setDialogOpen] = useState(false)
  const [editingUser, setEditingUser] = useState<User | null>(null)
  const [formData, setFormData] = useState<UserFormData>(initialFormData)
  const [errors, setErrors] = useState<Partial<Record<keyof UserFormData, string>>>({})
  const [saving, setSaving] = useState(false)
  const [searchQuery, setSearchQuery] = useState("")

  const fetchData = useCallback(async () => {
    if (!company) return
    setLoading(true)

    const [usersResult, branchesResult] = await Promise.all([
      supabase
        .from("users")
        .select("*")
        .eq("company_id", company.id)
        .is("deleted_at", null)
        .order("created_at", { ascending: true }),
      supabase
        .from("branches")
        .select("*")
        .eq("company_id", company.id)
        .eq("is_active", true)
        .is("deleted_at", null)
        .order("name"),
    ])

    if (usersResult.error) {
      toast.error("Failed to load users")
    } else {
      setUsers(usersResult.data || [])
    }

    setBranches(branchesResult.data || [])
    setLoading(false)
  }, [company, supabase])

  useEffect(() => {
    fetchData()
  }, [fetchData])

  const filteredUsers = users.filter(
    (u) =>
      u.full_name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      u.email.toLowerCase().includes(searchQuery.toLowerCase()) ||
      u.role.toLowerCase().includes(searchQuery.toLowerCase())
  )

  const getBranchName = (branchId: string | null) => {
    if (!branchId) return "—"
    return branches.find((b) => b.id === branchId)?.name || "—"
  }

  const validateForm = (): boolean => {
    const newErrors: Partial<Record<keyof UserFormData, string>> = {}

    if (!formData.first_name.trim()) newErrors.first_name = "First name is required"
    if (!formData.last_name.trim()) newErrors.last_name = "Last name is required"
    if (!formData.email.trim()) {
      newErrors.email = "Email is required"
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(formData.email.trim())) {
      newErrors.email = "Invalid email format"
    }

    if (!editingUser) {
      if (!formData.password) {
        newErrors.password = "Password is required"
      } else if (formData.password.length < 6) {
        newErrors.password = "Password must be at least 6 characters"
      }
      if (formData.password !== formData.confirm_password) {
        newErrors.confirm_password = "Passwords do not match"
      }
    }

    setErrors(newErrors)
    return Object.keys(newErrors).length === 0
  }

  const openAddDialog = () => {
    setEditingUser(null)
    setFormData(initialFormData)
    setErrors({})
    setDialogOpen(true)
  }

  const openEditDialog = (user: User) => {
    setEditingUser(user)
    const nameParts = user.full_name.split(' ')
    setFormData({
      first_name: nameParts[0] || "",
      last_name: nameParts.slice(1).join(' ') || "",
      email: user.email,
      phone: user.phone || "",
      role: user.role,
      branch_id: user.branch_id || "",
      password: "",
      confirm_password: "",
    })
    setErrors({})
    setDialogOpen(true)
  }

  const handleSave = async () => {
    if (!validateForm() || !company) return
    setSaving(true)

    try {
      if (editingUser) {
        const { error } = await supabase
          .from("users")
          .update({
            full_name: `${formData.first_name.trim()} ${formData.last_name.trim()}`.trim(),
            email: formData.email.trim().toLowerCase(),
            phone: formData.phone.trim() || null,
            role: formData.role,
            branch_id: formData.branch_id || null,
            updated_at: new Date().toISOString(),
          })
          .eq("id", editingUser.id)

        if (error) throw error
        toast.success("User updated successfully")
      } else {
        const response = await fetch("/api/users", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            email: formData.email.trim().toLowerCase(),
            password: formData.password,
            full_name: `${formData.first_name.trim()} ${formData.last_name.trim()}`.trim(),
            phone: formData.phone.trim() || null,
            role: formData.role,
            branch_id: formData.branch_id || null,
          }),
        })

        const result = await response.json()

        if (!response.ok) {
          throw new Error(result.error || "Failed to create user")
        }

        toast.success("User created successfully")
      }

      setDialogOpen(false)
      fetchData()
    } catch (error) {
      toast.error(resolveClientErrorMessage(error, "USER_SAVE_FAILED"))
    } finally {
      setSaving(false)
    }
  }

  const toggleActive = async (user: User) => {
    const { error } = await supabase
      .from("users")
      .update({ is_active: !user.is_active, updated_at: new Date().toISOString() })
      .eq("id", user.id)

    if (error) {
      toast.error("Failed to update user status")
    } else {
      toast.success(`User ${user.is_active ? "deactivated" : "activated"}`)
      fetchData()
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Users</h1>
          <p className="text-sm text-muted-foreground">
            Manage team members and their access
          </p>
        </div>
        <Button onClick={openAddDialog} className="gap-2 shrink-0 self-start sm:self-auto">
          <Plus className="h-4 w-4" />
          Add User
        </Button>
      </div>

      <Card>
        <CardHeader className="pb-3">
          <div className="flex items-center gap-4">
            <div className="relative flex-1 max-w-sm">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                placeholder="Search users..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-9"
              />
            </div>
            <Badge className="bg-secondary text-secondary-foreground">
              {filteredUsers.length} {filteredUsers.length === 1 ? "user" : "users"}
            </Badge>
          </div>
        </CardHeader>
        <CardContent>
          {loading ? (
            <div className="flex items-center justify-center py-12">
              <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
            </div>
          ) : filteredUsers.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-12 text-center">
              <UserCog className="h-12 w-12 text-muted-foreground/50 mb-3" />
              <p className="text-sm font-medium text-muted-foreground">
                {searchQuery ? "No users match your search" : "No users yet"}
              </p>
              {!searchQuery && (
                <Button variant="outline" size="sm" className="mt-3" onClick={openAddDialog}>
                  <Plus className="mr-2 h-4 w-4" />
                  Add your first user
                </Button>
              )}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead>
                  <tr className="border-b text-left">
                    <th className="pb-3 text-xs font-medium text-muted-foreground uppercase tracking-wider">
                      User
                    </th>
                    <th className="pb-3 text-xs font-medium text-muted-foreground uppercase tracking-wider">
                      Role
                    </th>
                    <th className="pb-3 text-xs font-medium text-muted-foreground uppercase tracking-wider">
                      Branch
                    </th>
                    <th className="pb-3 text-xs font-medium text-muted-foreground uppercase tracking-wider">
                      Status
                    </th>
                    <th className="pb-3 text-xs font-medium text-muted-foreground uppercase tracking-wider">
                      Last Login
                    </th>
                    <th className="pb-3 text-xs font-medium text-muted-foreground uppercase tracking-wider text-right">
                      Actions
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {filteredUsers.map((user) => (
                    <tr key={user.id} className="group">
                      <td className="py-3.5">
                        <div className="flex items-center gap-3">
                          <div className="flex h-9 w-9 items-center justify-center rounded-full bg-muted text-xs font-medium">
                            {user.full_name.split(' ').map(n => n[0]).join('').slice(0, 2).toUpperCase()}
                          </div>
                          <div>
                            <p className="font-medium">
                              {user.full_name}
                            </p>
                            <div className="flex items-center gap-1 text-xs text-muted-foreground">
                              <Mail className="h-3 w-3" />
                              {user.email}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="py-3.5">
                        <Badge
                          className={cn(
                            "text-xs font-medium capitalize border",
                            ROLE_BADGE_STYLES[user.role]
                          )}
                        >
                          {user.role}
                        </Badge>
                      </td>
                      <td className="py-3.5 text-sm text-muted-foreground">
                        {getBranchName(user.branch_id)}
                      </td>
                      <td className="py-3.5">
                        <Switch
                          checked={user.is_active}
                          onCheckedChange={() => toggleActive(user)}
                        />
                      </td>
                      <td className="py-3.5 text-sm text-muted-foreground">
                        {user.updated_at
                          ? formatDate(user.updated_at, "MMM dd, yyyy HH:mm")
                          : "Never"}
                      </td>
                      <td className="py-3.5 text-right">
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8 opacity-0 group-hover:opacity-100 transition-opacity"
                          onClick={() => openEditDialog(user)}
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
            <DialogTitle>{editingUser ? "Edit User" : "Add User"}</DialogTitle>
            <DialogDescription>
              {editingUser
                ? "Update user details below."
                : "Invite a new team member."}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-2">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="first_name">
                  First Name <span className="text-destructive">*</span>
                </Label>
                <Input
                  id="first_name"
                  placeholder="John"
                  value={formData.first_name}
                  onChange={(e) =>
                    setFormData({ ...formData, first_name: e.target.value })
                  }
                  className={cn(errors.first_name && "border-destructive")}
                />
                {errors.first_name && (
                  <p className="text-xs text-destructive">{errors.first_name}</p>
                )}
              </div>
              <div className="space-y-2">
                <Label htmlFor="last_name">
                  Last Name <span className="text-destructive">*</span>
                </Label>
                <Input
                  id="last_name"
                  placeholder="Doe"
                  value={formData.last_name}
                  onChange={(e) =>
                    setFormData({ ...formData, last_name: e.target.value })
                  }
                  className={cn(errors.last_name && "border-destructive")}
                />
                {errors.last_name && (
                  <p className="text-xs text-destructive">{errors.last_name}</p>
                )}
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="email">
                Email <span className="text-destructive">*</span>
              </Label>
              <Input
                id="email"
                type="email"
                placeholder="john@example.com"
                value={formData.email}
                onChange={(e) =>
                  setFormData({ ...formData, email: e.target.value })
                }
                className={cn(errors.email && "border-destructive")}
              />
              {errors.email && (
                <p className="text-xs text-destructive">{errors.email}</p>
              )}
            </div>

            <div className="space-y-2">
              <Label htmlFor="phone">Phone</Label>
              <Input
                id="phone"
                placeholder="+254 712 345 678"
                value={formData.phone}
                onChange={(e) =>
                  setFormData({ ...formData, phone: e.target.value })
                }
              />
            </div>

            {!editingUser && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="password">
                    Password <span className="text-destructive">*</span>
                  </Label>
                  <Input
                    id="password"
                    type="password"
                    placeholder="Min 6 characters"
                    value={formData.password}
                    onChange={(e) =>
                      setFormData({ ...formData, password: e.target.value })
                    }
                    className={cn(errors.password && "border-destructive")}
                  />
                  {errors.password && (
                    <p className="text-xs text-destructive">{errors.password}</p>
                  )}
                </div>
                <div className="space-y-2">
                  <Label htmlFor="confirm_password">
                    Confirm Password <span className="text-destructive">*</span>
                  </Label>
                  <Input
                    id="confirm_password"
                    type="password"
                    placeholder="Re-enter password"
                    value={formData.confirm_password}
                    onChange={(e) =>
                      setFormData({ ...formData, confirm_password: e.target.value })
                    }
                    className={cn(errors.confirm_password && "border-destructive")}
                  />
                  {errors.confirm_password && (
                    <p className="text-xs text-destructive">{errors.confirm_password}</p>
                  )}
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>
                  Role <span className="text-destructive">*</span>
                </Label>
                <Select
                  value={formData.role}
                  onValueChange={(value) =>
                    setFormData({ ...formData, role: value as User["role"] })
                  }
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Select role" />
                  </SelectTrigger>
                  <SelectContent>
                    {USER_ROLES.filter((r) => ["manager", "cashier", "viewer"].includes(r.value)).map((role) => (
                      <SelectItem key={role.value} value={role.value}>
                        {role.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>Branch</Label>
                <Select
                  value={formData.branch_id}
                  onValueChange={(value) =>
                    setFormData({ ...formData, branch_id: value })
                  }
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Select branch" />
                  </SelectTrigger>
                  <SelectContent>
                    {branches.map((branch) => (
                      <SelectItem key={branch.id} value={branch.id}>
                        {branch.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setDialogOpen(false)}>
              Cancel
            </Button>
            <Button onClick={handleSave} disabled={saving}>
              {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              {editingUser ? "Save Changes" : "Create User"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
