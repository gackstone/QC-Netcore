import { z } from "zod"

export const loginSchema = z.object({
  email: z.string().email("Invalid email address"),
  password: z.string().min(6, "Password must be at least 6 characters"),
})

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
