import { z } from "zod"

export const passwordSchema = z
  .string()
  .min(8, "Password must be at least 8 characters")
  .max(128, "Password must be less than 128 characters")
  .regex(/[A-Z]/, "Password must contain at least one uppercase letter")
  .regex(/[a-z]/, "Password must contain at least one lowercase letter")
  .regex(/[0-9]/, "Password must contain at least one number")

export const loginSchema = z.object({
  identifier: z.string().trim().min(1, "Email or username is required").max(150),
  password: z.string().min(1, "Password is required").max(128),
  rememberMe: z.boolean().optional().default(false),
  csrfToken: z.string().min(16, "Invalid security token"),
})

export const signUpSchema = z
  .object({
    storeName: z
      .string()
      .trim()
      .min(2, "Business / store name must be at least 2 characters")
      .max(100, "Store name is too long"),
    fullName: z
      .string()
      .trim()
      .min(2, "Full name must be at least 2 characters")
      .max(100, "Full name is too long"),
    email: z.string().trim().toLowerCase().email("Please enter a valid email address"),
    phone: z
      .string()
      .trim()
      .min(7, "Please enter a valid phone number")
      .max(25, "Phone number is too long")
      .regex(/^[+\d\s\-()]+$/, "Phone number contains invalid characters"),
    password: passwordSchema,
    confirmPassword: z.string().min(1, "Please confirm your password"),
    csrfToken: z.string().min(16, "Invalid security token"),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: "Passwords do not match",
    path: ["confirmPassword"],
  })

export const forgotPasswordSchema = z.object({
  email: z.string().trim().toLowerCase().email("Please enter a valid email address"),
  csrfToken: z.string().min(16, "Invalid security token"),
})

export const resetPasswordSchema = z
  .object({
    token: z.string().min(16, "Invalid or missing reset token").optional(),
    password: passwordSchema,
    confirmPassword: z.string().min(1, "Please confirm your password"),
    csrfToken: z.string().min(16, "Invalid security token"),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: "Passwords do not match",
    path: ["confirmPassword"],
  })

export function evaluatePasswordStrength(password: string): {
  score: 0 | 1 | 2 | 3 | 4
  label: "Too Short" | "Weak" | "Fair" | "Good" | "Strong"
  color: string
  checks: {
    minLength: boolean
    hasUpper: boolean
    hasLower: boolean
    hasNumber: boolean
    hasSpecial: boolean
  }
} {
  const checks = {
    minLength: password.length >= 8,
    hasUpper: /[A-Z]/.test(password),
    hasLower: /[a-z]/.test(password),
    hasNumber: /[0-9]/.test(password),
    hasSpecial: /[^A-Za-z0-9]/.test(password),
  }

  if (!password || password.length < 8) {
    return { score: 0, label: "Too Short", color: "bg-red-500", checks }
  }

  let points = 0
  if (checks.minLength) points++
  if (checks.hasUpper && checks.hasLower) points++
  if (checks.hasNumber) points++
  if (checks.hasSpecial || password.length >= 12) points++

  const score = Math.min(4, Math.max(1, points)) as 1 | 2 | 3 | 4
  const map: Record<1 | 2 | 3 | 4, { label: "Weak" | "Fair" | "Good" | "Strong"; color: string }> = {
    1: { label: "Weak", color: "bg-red-500" },
    2: { label: "Fair", color: "bg-amber-500" },
    3: { label: "Good", color: "bg-blue-500" },
    4: { label: "Strong", color: "bg-emerald-500" },
  }

  return {
    score,
    label: map[score].label,
    color: map[score].color,
    checks,
  }
}

export const productSchema = z.object({
  name: z.string().min(1, "Product name is required"),
  description: z.string().optional(),
  sku: z.string().min(1, "SKU is required"),
  barcode: z.string().optional(),
  category_id: z.string().uuid().optional().nullable(),
  unit_price: z.number().min(0, "Price must be positive"),
  cost_price: z.number().min(0, "Cost must be positive"),
  tax_rate: z.number().min(0).max(100),
  unit: z.string().min(1, "Unit is required"),
  min_stock: z.number().min(0),
  track_stock: z.boolean(),
  is_active: z.boolean(),
  image_url: z.string().url().optional().nullable(),
  image_path: z.string().optional().nullable(),
  image_provider: z.string().optional(),
  image_mime_type: z.string().optional().nullable(),
  image_size: z.number().optional().nullable(),
  image_width: z.number().optional().nullable(),
  image_height: z.number().optional().nullable(),
})

export const customerSchema = z.object({
  full_name: z.string().min(1, "Full name is required"),
  email: z.string().email().optional().nullable(),
  phone: z.string().optional().nullable(),
  address: z.string().optional().nullable(),
  tax_number: z.string().optional().nullable(),
  credit_limit: z.number().min(0),
  notes: z.string().optional().nullable(),
  is_active: z.boolean(),
})

export const supplierSchema = z.object({
  name: z.string().min(1, "Supplier name is required"),
  contact_person: z.string().optional().nullable(),
  email: z.string().email().optional().nullable(),
  phone: z.string().optional().nullable(),
  address: z.string().optional().nullable(),
  city: z.string().optional().nullable(),
  pin_number: z.string().optional().nullable(),
  payment_terms: z.number().min(0),
  notes: z.string().optional().nullable(),
  is_active: z.boolean(),
})

export const expenseSchema = z.object({
  category: z.string().min(1, "Category is required"),
  description: z.string().min(1, "Description is required"),
  amount: z.number().positive("Amount must be positive"),
  expense_date: z.string().min(1, "Date is required"),
  receipt_url: z.string().url().optional().nullable(),
  notes: z.string().optional().nullable(),
})

export const branchSchema = z.object({
  name: z.string().min(1, "Branch name is required"),
  code: z.string().min(1, "Branch code is required"),
  phone: z.string().optional().nullable(),
  address: z.string().optional().nullable(),
  city: z.string().optional().nullable(),
  is_active: z.boolean(),
})

export const categorySchema = z.object({
  name: z.string().min(1, "Category name is required"),
  description: z.string().optional().nullable(),
  parent_id: z.string().uuid().optional().nullable(),
  sort_order: z.number().min(0),
})

export const userSchema = z.object({
  first_name: z.string().min(1, "First name is required"),
  last_name: z.string().min(1, "Last name is required"),
  email: z.string().email("Invalid email"),
  phone: z.string().optional().nullable(),
  role: z.enum(["owner", "admin", "manager", "cashier", "viewer"]),
  branch_id: z.string().uuid().optional().nullable(),
  is_active: z.boolean(),
})

export const roleSchema = z.object({
  name: z.string().min(1, "Role name is required"),
  description: z.string().optional().nullable(),
  permissions: z.record(z.string(), z.boolean()),
})

export const salePaymentSchema = z.object({
  payment_method: z.enum(["cash", "mpesa", "card", "bank_transfer", "credit"]),
  amount_paid: z.number().min(0),
  mpesa_reference: z.string().optional().nullable(),
})

export type LoginInput = z.infer<typeof loginSchema>
export type ProductInput = z.infer<typeof productSchema>
export type CustomerInput = z.infer<typeof customerSchema>
export type SupplierInput = z.infer<typeof supplierSchema>
export type ExpenseInput = z.infer<typeof expenseSchema>
export type BranchInput = z.infer<typeof branchSchema>
export type CategoryInput = z.infer<typeof categorySchema>
export type UserInput = z.infer<typeof userSchema>
export type RoleInput = z.infer<typeof roleSchema>
export type SalePaymentInput = z.infer<typeof salePaymentSchema>
