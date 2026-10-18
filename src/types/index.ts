export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export interface Database {
  public: {
    Tables: {
      companies: {
        Row: Company
        Insert: Omit<Company, 'id' | 'created_at' | 'updated_at'>
        Update: Partial<Omit<Company, 'id' | 'created_at' | 'updated_at'>>
      }
      branches: {
        Row: Branch
        Insert: Omit<Branch, 'id' | 'created_at' | 'updated_at'>
        Update: Partial<Omit<Branch, 'id' | 'created_at' | 'updated_at'>>
      }
      users: {
        Row: User
        Insert: Omit<User, 'id' | 'created_at' | 'updated_at'>
        Update: Partial<Omit<User, 'id' | 'created_at' | 'updated_at'>>
      }
      roles: {
        Row: Role
        Insert: Omit<Role, 'id' | 'created_at' | 'updated_at'>
        Update: Partial<Omit<Role, 'id' | 'created_at' | 'updated_at'>>
      }
      categories: {
        Row: Category
        Insert: Omit<Category, 'id' | 'created_at' | 'updated_at'>
        Update: Partial<Omit<Category, 'id' | 'created_at' | 'updated_at'>>
      }
      products: {
        Row: Product
        Insert: Omit<Product, 'id' | 'created_at' | 'updated_at'>
        Update: Partial<Omit<Product, 'id' | 'created_at' | 'updated_at'>>
      }
      customers: {
        Row: Customer
        Insert: Omit<Customer, 'id' | 'created_at' | 'updated_at'>
        Update: Partial<Omit<Customer, 'id' | 'created_at' | 'updated_at'>>
      }
      suppliers: {
        Row: Supplier
        Insert: Omit<Supplier, 'id' | 'created_at' | 'updated_at'>
        Update: Partial<Omit<Supplier, 'id' | 'created_at' | 'updated_at'>>
      }
      stock_movements: {
        Row: StockMovement
        Insert: Omit<StockMovement, 'id' | 'created_at'>
        Update: Partial<Omit<StockMovement, 'id' | 'created_at'>>
      }
      sales: {
        Row: Sale
        Insert: Omit<Sale, 'id' | 'created_at' | 'updated_at'>
        Update: Partial<Omit<Sale, 'id' | 'created_at' | 'updated_at'>>
      }
      sale_items: {
        Row: SaleItem
        Insert: Omit<SaleItem, 'id' | 'created_at'>
        Update: Partial<Omit<SaleItem, 'id' | 'created_at'>>
      }
      purchases: {
        Row: Purchase
        Insert: Omit<Purchase, 'id' | 'created_at' | 'updated_at'>
        Update: Partial<Omit<Purchase, 'id' | 'created_at' | 'updated_at'>>
      }
      purchase_items: {
        Row: PurchaseItem
        Insert: Omit<PurchaseItem, 'id' | 'created_at'>
        Update: Partial<Omit<PurchaseItem, 'id' | 'created_at'>>
      }
      expenses: {
        Row: Expense
        Insert: Omit<Expense, 'id' | 'created_at' | 'updated_at'>
        Update: Partial<Omit<Expense, 'id' | 'created_at' | 'updated_at'>>
      }
      audit_logs: {
        Row: AuditLog
        Insert: Omit<AuditLog, 'id' | 'created_at'>
        Update: Partial<Omit<AuditLog, 'id' | 'created_at'>>
      }
    }
    Enums: {
      user_role: 'owner' | 'admin' | 'manager' | 'cashier' | 'viewer'
      payment_method: 'cash' | 'mpesa' | 'card' | 'bank_transfer' | 'credit'
      sale_status: 'pending' | 'completed' | 'cancelled' | 'refunded'
      purchase_status: 'draft' | 'ordered' | 'received' | 'cancelled'
      stock_movement_type: 'purchase' | 'sale' | 'adjustment' | 'return' | 'transfer' | 'damage'
    }
  }
}

export interface Company {
  id: string
  name: string
  registration_number: string | null
  pin_number: string | null
  phone: string | null
  email: string | null
  address: string | null
  city: string | null
  logo_url: string | null
  currency: string
  tax_rate: number
  created_at: string
  updated_at: string
  settings?: Json
  deleted_at: string | null
}

export interface ReceiptSettings {
  ticket_prefix?: string
  date_format?: "YYYYMMDD" | "YYMMDD" | "NONE"
  include_time?: boolean
  sequence_length?: number
  paper_size?: "58mm" | "80mm" | "A4"
  show_logo?: boolean
  show_pin?: boolean
  show_cashier?: boolean
  show_customer?: boolean
  show_barcode?: boolean
  receipt_header?: string
  receipt_footer?: string
}

export interface Branch {
  id: string
  company_id: string
  name: string
  code: string
  phone: string | null
  address: string | null
  city: string | null
  is_active: boolean
  is_default: boolean
  created_at: string
  updated_at: string
  deleted_at: string | null
}

export interface User {
  id: string
  company_id: string
  merchant_id?: string
  branch_id: string | null
  full_name: string
  name?: string
  username?: string | null
  email: string
  phone: string | null
  password_hash?: string | null
  role: 'owner' | 'admin' | 'manager' | 'cashier' | 'viewer'
  status?: 'active' | 'pending' | 'disabled'
  avatar_url: string | null
  is_active: boolean
  email_verified_at?: string | null
  last_login_at?: string | null
  failed_attempts?: number
  locked_until?: string | null
  must_change_password?: boolean
  created_at: string
  updated_at: string
  deleted_at: string | null
}

export interface Role {
  id: string
  company_id: string
  name: string
  description: string | null
  permissions: Json
  is_system: boolean
  created_at: string
  updated_at: string
  deleted_at: string | null
}

export interface Category {
  id: string
  company_id: string
  name: string
  description: string | null
  parent_id: string | null
  sort_order: number
  created_at: string
  updated_at: string
  deleted_at: string | null
}

export interface Product {
  id: string
  company_id: string
  category_id: string | null
  name: string
  description: string | null
  sku: string
  barcode: string | null
  unit_price: number
  cost_price: number
  tax_rate: number
  unit: string
  min_stock: number
  image_url: string | null
  image_path: string | null
  thumbnail_path: string | null
  image_provider: string
  image_mime_type: string | null
  image_size: number | null
  image_width: number | null
  image_height: number | null
  is_active: boolean
  track_stock: boolean
  created_at: string
  updated_at: string
  deleted_at: string | null
}

export interface Customer {
  id: string
  company_id: string
  full_name: string
  email: string | null
  phone: string | null
  address: string | null
  tax_number: string | null
  credit_limit: number
  current_balance: number
  notes: string | null
  is_active: boolean
  created_at: string
  updated_at: string
  deleted_at: string | null
}

export interface Supplier {
  id: string
  company_id: string
  name: string
  contact_person: string | null
  email: string | null
  phone: string | null
  address: string | null
  city: string | null
  pin_number: string | null
  payment_terms: number
  current_balance: number
  notes: string | null
  is_active: boolean
  created_at: string
  updated_at: string
  deleted_at: string | null
}

export interface StockMovement {
  id: string
  company_id: string
  branch_id: string
  product_id: string
  type: 'purchase' | 'sale' | 'adjustment' | 'return' | 'transfer' | 'damage'
  quantity: number
  reference_type: string | null
  reference_id: string | null
  notes: string | null
  performed_by: string
  created_at: string
}

export interface Sale {
  id: string
  company_id: string
  branch_id: string
  customer_id: string | null
  user_id: string
  invoice_number: string
  status: 'pending' | 'completed' | 'cancelled' | 'refunded'
  payment_method: 'cash' | 'mpesa' | 'card' | 'bank_transfer' | 'credit'
  subtotal: number
  tax_amount: number
  discount_amount: number
  total_amount: number
  amount_paid: number
  change_amount: number
  notes: string | null
  mpesa_reference: string | null
  kra_timestamp: string | null
  ticket_number?: string | null
  idempotency_key?: string | null
  reprint_count: number
  parent_sale_id?: string | null
  void_reason?: string | null
  voided_at?: string | null
  voided_by?: string | null
  created_at: string
  updated_at: string
  deleted_at: string | null
}

export interface SaleItem {
  id: string
  sale_id: string
  product_id: string
  product_name: string
  quantity: number
  unit_price: number
  cost_price: number
  tax_rate: number
  discount_amount: number
  total: number
  created_at: string
}

export interface Purchase {
  id: string
  company_id: string
  branch_id: string
  supplier_id: string | null
  user_id: string
  purchase_number: string
  status: 'draft' | 'ordered' | 'received' | 'cancelled'
  payment_method: 'cash' | 'mpesa' | 'card' | 'bank_transfer' | 'credit'
  subtotal: number
  tax_amount: number
  total_amount: number
  amount_paid: number
  notes: string | null
  received_at: string | null
  created_at: string
  updated_at: string
  deleted_at: string | null
}

export interface PurchaseItem {
  id: string
  purchase_id: string
  product_id: string
  product_name: string
  quantity: number
  received_quantity: number
  unit_cost: number
  tax_rate: number
  total: number
  created_at: string
}

export interface Expense {
  id: string
  company_id: string
  branch_id: string
  user_id: string
  category: string
  description: string
  amount: number
  receipt_url: string | null
  expense_date: string
  notes: string | null
  created_at: string
  updated_at: string
  deleted_at: string | null
}

export interface AuditLog {
  id: string
  company_id: string
  user_id: string
  action: string
  entity_type: string
  entity_id: string
  old_data: Json | null
  new_data: Json | null
  ip_address: string | null
  user_agent: string | null
  created_at: string
}

export interface CartItem {
  product: Product
  quantity: number
  discount: number
  total: number
}

export interface POSState {
  cart: CartItem[]
  selectedCustomer: Customer | null
  paymentMethod: 'cash' | 'mpesa' | 'card' | 'bank_transfer' | 'credit'
  searchQuery: string
  selectedCategory: string | null
}

export type DatabaseTable =
  | 'companies'
  | 'branches'
  | 'users'
  | 'roles'
  | 'categories'
  | 'products'
  | 'customers'
  | 'suppliers'
  | 'stock_movements'
  | 'sales'
  | 'sale_items'
  | 'purchases'
  | 'purchase_items'
  | 'expenses'
  | 'audit_logs'

export interface MpesaTransaction {
  id: string
  company_id: string
  branch_id: string
  sale_id: string | null
  user_id: string
  merchant_request_id: string | null
  checkout_request_id: string
  phone_number: string
  amount: number
  account_reference: string
  transaction_desc: string | null
  status: 'pending' | 'success' | 'failed' | 'timeout' | 'error'
  result_code: string | null
  result_desc: string | null
  mpesa_receipt: string | null
  callback_payload: Record<string, unknown> | null
  initiated_at: string
  callback_received_at: string | null
  created_at: string
  updated_at: string
}

export interface PaymentChannel {
  id: string
  company_id: string
  branch_id: string | null
  provider: string
  channel_type: 'till' | 'paybill' | 'bank'
  payhero_channel_id: number
  display_name: string
  till_number: string | null
  paybill_number: string | null
  account_reference: string | null
  bank_name: string | null
  status: 'pending' | 'connected' | 'disconnected' | 'error'
  is_default: boolean
  metadata: Record<string, unknown> | null
  created_at: string
  updated_at: string
}

export interface PaymentTransaction {
  id: string
  company_id: string
  branch_id: string
  sale_id: string | null
  payment_channel_id: string
  user_id: string
  provider: string
  provider_transaction_id: string | null
  external_reference: string
  checkout_request_id: string | null
  merchant_request_id: string | null
  phone_number: string
  amount: number
  currency: string
  status: 'pending' | 'processing' | 'completed' | 'failed' | 'cancelled' | 'expired' | 'reversed'
  result_code: string | null
  result_description: string | null
  mpesa_receipt: string | null
  callback_payload: Record<string, unknown> | null
  initiated_at: string
  completed_at: string | null
  failed_at: string | null
  created_at: string
  updated_at: string
}
