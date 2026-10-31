"use client"

import { useEffect, useState, useCallback } from "react"
import { createClient } from "@/lib/supabase/client"
import { useAuth } from "@/hooks/use-auth"
import { useDebounce } from "@/hooks/use-debounce"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Skeleton } from "@/components/ui/skeleton"
import { Textarea } from "@/components/ui/textarea"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { cn, formatCurrency } from "@/lib/utils"
import { PRODUCT_UNITS, ITEMS_PER_PAGE } from "@/lib/constants"
import { productSchema, type ProductInput } from "@/lib/validations"
import toast from "react-hot-toast"
import {
  Plus,
  Search,
  Package,
  Pencil,
  Trash2,
  ChevronLeft,
  ChevronRight,
  X,
  ScanBarcode,
  Camera,
} from "lucide-react"
import { ImageUploader } from "@/components/ui/image-uploader"
import { createImageStorageService } from "@/lib/image-storage"
import { BarcodeScanner } from "@/components/scanner/barcode-scanner"
import { ProductImageCapture, type ProcessedImage } from "@/components/scanner/product-image-capture"
import type { Product, Category } from "@/types"

interface ProductFormData {
  name: string
  description: string
  sku: string
  barcode: string
  category_id: string
  unit_price: number
  cost_price: number
  tax_rate: number
  unit: string
  min_stock: number
  track_stock: boolean
  is_active: boolean
}

const defaultFormData: ProductFormData = {
  name: "",
  description: "",
  sku: "",
  barcode: "",
  category_id: "",
  unit_price: 0,
  cost_price: 0,
  tax_rate: 16,
  unit: "piece",
  min_stock: 0,
  track_stock: true,
  is_active: true,
}

export default function ProductsPage() {
  const { user } = useAuth()
  const [products, setProducts] = useState<Product[]>([])
  const [categories, setCategories] = useState<Category[]>([])
  const [loading, setLoading] = useState(true)
  const [searchQuery, setSearchQuery] = useState("")
  const [filterCategory, setFilterCategory] = useState<string>("all")
  const [page, setPage] = useState(1)
  const [totalCount, setTotalCount] = useState(0)
  const [dialogOpen, setDialogOpen] = useState(false)
  const [editingProduct, setEditingProduct] = useState<Product | null>(null)
  const [formData, setFormData] = useState<ProductFormData>(defaultFormData)
  const [saving, setSaving] = useState(false)
  const [imageFile, setImageFile] = useState<File | null>(null)
  const [imageRemoved, setImageRemoved] = useState(false)
  const [scannerOpen, setScannerOpen] = useState(false)
  const [imageCaptureOpen, setImageCaptureOpen] = useState(false)
  const [processedImage, setProcessedImage] = useState<ProcessedImage | null>(null)

  const debouncedSearch = useDebounce(searchQuery, 300)

  const fetchProducts = useCallback(async () => {
    if (!user) return

    const supabase = createClient()
    const from = (page - 1) * ITEMS_PER_PAGE
    const to = from + ITEMS_PER_PAGE - 1

    let query = supabase
      .from("products")
      .select("*", { count: "exact" })
      .eq("company_id", user.company_id)
      .is("deleted_at", null)

    if (debouncedSearch) {
      query = query.or(
        `name.ilike.%${debouncedSearch}%,sku.ilike.%${debouncedSearch}%,barcode.ilike.%${debouncedSearch}%`
      )
    }

    if (filterCategory !== "all") {
      query = query.eq("category_id", filterCategory)
    }

    const { data, count } = await query
      .order("name")
      .range(from, to)

    setProducts((data as Product[]) ?? [])
    setTotalCount(count ?? 0)
    setLoading(false)
  }, [user, page, debouncedSearch, filterCategory])

  useEffect(() => {
    if (!user) return

    async function fetchCategories() {
      const supabase = createClient()
      const { data } = await supabase
        .from("categories")
        .select("*")
        .eq("company_id", user!.company_id)
        .is("deleted_at", null)
        .order("name")
      setCategories((data as Category[]) ?? [])
    }

    fetchCategories()
  }, [user])

  useEffect(() => {
    fetchProducts()
  }, [fetchProducts])

  useEffect(() => {
    setPage(1)
  }, [debouncedSearch, filterCategory])

  function openCreateDialog() {
    setEditingProduct(null)
    setFormData(defaultFormData)
    setImageFile(null)
    setImageRemoved(false)
    setProcessedImage(null)
    setDialogOpen(true)
  }

  function openEditDialog(product: Product) {
    setEditingProduct(product)
    setFormData({
      name: product.name,
      description: product.description ?? "",
      sku: product.sku,
      barcode: product.barcode ?? "",
      category_id: product.category_id ?? "",
      unit_price: product.unit_price,
      cost_price: product.cost_price,
      tax_rate: product.tax_rate,
      unit: product.unit,
      min_stock: product.min_stock,
      track_stock: product.track_stock,
      is_active: product.is_active,
    })
    setImageFile(null)
    setImageRemoved(false)
    setProcessedImage(null)
    setDialogOpen(true)
  }

  async function handleBarcodeScan(barcode: string) {
    if (!user) return

    const normalizedBarcode = barcode.trim().replace(/[\s\-]/g, "").toLowerCase()

    const supabase = createClient()
    const { data: products } = await supabase
      .from("products")
      .select("*")
      .eq("company_id", user.company_id)
      .is("deleted_at", null)
      .not("barcode", "is", null)

    const existing = products?.find(
      (p) => p.barcode && p.barcode.trim().replace(/[\s\-]/g, "").toLowerCase() === normalizedBarcode
    )

    if (existing) {
      openEditDialog(existing as Product)
      toast.success("Product found")
    } else {
      if (dialogOpen) {
        setFormData(prev => ({
          ...prev,
          barcode,
        }))
      } else {
        setEditingProduct(null)
        setFormData({
          ...defaultFormData,
          barcode,
        })
        setImageFile(null)
        setImageRemoved(false)
        setProcessedImage(null)
        setDialogOpen(true)
      }
      toast.success("Barcode scanned: " + barcode)
    }
  }

  function handleImageCapture(image: ProcessedImage) {
    setProcessedImage(image)
    setImageFile(image.main)
    setImageRemoved(false)
  }

  async function handleSave() {
    if (!user) return

    const input: ProductInput = {
      name: formData.name,
      description: formData.description || undefined,
      sku: formData.sku,
      barcode: formData.barcode || undefined,
      category_id: formData.category_id || null,
      unit_price: formData.unit_price,
      cost_price: formData.cost_price,
      tax_rate: formData.tax_rate,
      unit: formData.unit,
      min_stock: formData.min_stock,
      track_stock: formData.track_stock,
      is_active: formData.is_active,
      image_url: editingProduct?.image_url ?? null,
      image_path: editingProduct?.image_path ?? null,
      image_provider: editingProduct?.image_provider ?? "supabase",
      image_mime_type: editingProduct?.image_mime_type ?? null,
      image_size: editingProduct?.image_size ?? null,
      image_width: editingProduct?.image_width ?? null,
      image_height: editingProduct?.image_height ?? null,
    }

    const result = productSchema.safeParse(input)
    if (!result.success) {
      toast.error(result.error.issues[0].message)
      return
    }

    setSaving(true)

    try {
      const supabase = createClient()
      const imageService = createImageStorageService()

      let imageUrl = input.image_url
      let imagePath = input.image_path
      let imageMime = input.image_mime_type
      let imageSize = input.image_size
      let imageWidth = input.image_width
      let imageHeight = input.image_height

      if (imageFile) {
        if (!user.company_id) {
          toast.error("Cannot upload image: company ID not found")
          setSaving(false)
          return
        }

        const productId = editingProduct?.id || crypto.randomUUID()
        const businessId = user.company_id

        if (editingProduct?.image_path) {
          const uploadResult = await imageService.replaceImage(
            imageFile,
            businessId,
            productId,
            editingProduct.image_path
          )
          imageUrl = uploadResult.url
          imagePath = uploadResult.path
          imageMime = uploadResult.mimeType
          imageSize = uploadResult.size
          imageWidth = uploadResult.width
          imageHeight = uploadResult.height
        } else {
          const uploadResult = await imageService.uploadImage(
            imageFile,
            businessId,
            productId
          )
          imageUrl = uploadResult.url
          imagePath = uploadResult.path
          imageMime = uploadResult.mimeType
          imageSize = uploadResult.size
          imageWidth = uploadResult.width
          imageHeight = uploadResult.height
        }
      } else if (imageRemoved && editingProduct?.image_path) {
        await imageService.deleteImage(editingProduct.image_path)
        imageUrl = null
        imagePath = null
        imageMime = null
        imageSize = null
        imageWidth = null
        imageHeight = null
      }

      if (editingProduct) {
        const { error } = await supabase
          .from("products")
          .update({
            name: input.name,
            description: input.description,
            sku: input.sku,
            barcode: input.barcode || null,
            category_id: input.category_id,
            unit_price: input.unit_price,
            cost_price: input.cost_price,
            tax_rate: input.tax_rate,
            unit: input.unit,
            min_stock: input.min_stock,
            track_stock: input.track_stock,
            is_active: input.is_active,
            image_url: imageUrl,
            image_path: imagePath,
            image_provider: "supabase",
            image_mime_type: imageMime,
            image_size: imageSize,
            image_width: imageWidth,
            image_height: imageHeight,
          })
          .eq("id", editingProduct.id)

        if (error) throw error
        toast.success("Product updated")
      } else {
        const newProductId = crypto.randomUUID()

        if (imageFile && !imageUrl) {
          const uploadResult = await imageService.uploadImage(
            imageFile,
            user.company_id,
            newProductId
          )
          imageUrl = uploadResult.url
          imagePath = uploadResult.path
          imageMime = uploadResult.mimeType
          imageSize = uploadResult.size
          imageWidth = uploadResult.width
          imageHeight = uploadResult.height
        }

        const { error } = await supabase.from("products").insert({
          id: newProductId,
          company_id: user.company_id,
          name: input.name,
          description: input.description,
          sku: input.sku,
          barcode: input.barcode || null,
          category_id: input.category_id,
          unit_price: input.unit_price,
          cost_price: input.cost_price,
          tax_rate: input.tax_rate,
          unit: input.unit,
          min_stock: input.min_stock,
          track_stock: input.track_stock,
          is_active: input.is_active,
          image_url: imageUrl,
          image_path: imagePath,
          image_provider: "supabase",
          image_mime_type: imageMime,
          image_size: imageSize,
          image_width: imageWidth,
          image_height: imageHeight,
        })

        if (error) throw error
        toast.success("Product created")
      }

      setDialogOpen(false)
      setImageFile(null)
      setImageRemoved(false)
      fetchProducts()
    } catch (error) {
      console.error("Save error:", error)
      toast.error("Failed to save product")
    } finally {
      setSaving(false)
    }
  }

  async function handleDelete(product: Product) {
    if (!confirm(`Delete "${product.name}"?`)) return

    try {
      const supabase = createClient()
      const { error } = await supabase
        .from("products")
        .update({ deleted_at: new Date().toISOString() })
        .eq("id", product.id)

      if (error) throw error

      if (product.image_path) {
        try {
          const imageService = createImageStorageService()
          await imageService.deleteImage(product.image_path)
        } catch {
          console.warn("Failed to delete product image:", product.image_path)
        }
      }

      toast.success("Product deleted")
      fetchProducts()
    } catch (error) {
      console.error("Delete error:", error)
      toast.error("Failed to delete product")
    }
  }

  const totalPages = Math.max(1, Math.ceil(totalCount / ITEMS_PER_PAGE))

  function getCategoryName(categoryId: string | null): string {
    if (!categoryId) return "—"
    return categories.find((c) => c.id === categoryId)?.name ?? "—"
  }

  const canManageProducts = user && ["owner", "admin", "manager"].includes(user.role)

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Products</h1>
          <p className="text-sm text-muted-foreground">
            Manage your product inventory
          </p>
        </div>
        {canManageProducts && (
          <Button onClick={openCreateDialog} className="shrink-0 self-start sm:self-auto">
            <Plus className="h-4 w-4 mr-2" />
            Add Product
          </Button>
        )}
      </div>

      <Card>
        <CardHeader>
          <div className="flex flex-col sm:flex-row sm:items-center gap-3">
            <div className="relative flex-1 w-full sm:max-w-sm">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Search by name, SKU, or barcode..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-9"
              />
            </div>
            <Select value={filterCategory} onValueChange={setFilterCategory}>
              <SelectTrigger className="w-full sm:w-48">
                <SelectValue placeholder="All Categories" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Categories</SelectItem>
                {categories.map((cat) => (
                  <SelectItem key={cat.id} value={cat.id}>
                    {cat.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </CardHeader>
        <CardContent>
          {loading ? (
            <div className="space-y-3">
              {Array.from({ length: 5 }).map((_, i) => (
                <Skeleton key={i} className="h-12 w-full rounded-lg" />
              ))}
            </div>
          ) : products.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-12 text-muted-foreground">
              <Package className="h-10 w-10 mb-3 opacity-30" />
              <p className="text-sm">No products found</p>
              <Button
                variant="outline"
                size="sm"
                className="mt-3"
                onClick={openCreateDialog}
              >
                <Plus className="h-4 w-4 mr-1" />
                Add your first product
              </Button>
            </div>
          ) : (
            <>
              <div className="rounded-lg border overflow-x-auto">
                <table className="w-full">
                  <thead>
                    <tr className="bg-muted/50">
                      <th className="text-left text-xs font-medium text-muted-foreground px-4 py-3">
                        Product
                      </th>
                      <th className="text-left text-xs font-medium text-muted-foreground px-4 py-3">
                        SKU
                      </th>
                      <th className="text-left text-xs font-medium text-muted-foreground px-4 py-3">
                        Category
                      </th>
                      <th className="text-right text-xs font-medium text-muted-foreground px-4 py-3">
                        Price
                      </th>
                      <th className="text-right text-xs font-medium text-muted-foreground px-4 py-3">
                        Cost
                      </th>
                      <th className="text-right text-xs font-medium text-muted-foreground px-4 py-3">
                        Min Stock
                      </th>
                      <th className="text-center text-xs font-medium text-muted-foreground px-4 py-3">
                        Status
                      </th>
                      <th className="text-right text-xs font-medium text-muted-foreground px-4 py-3">
                        Actions
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {products.map((product) => (
                      <tr key={product.id} className="hover:bg-muted/30 transition-colors">
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-3">
                            <div className="h-9 w-9 rounded-lg bg-muted flex items-center justify-center shrink-0">
                              {product.image_url ? (
                                <img
                                  src={product.image_url}
                                  alt={product.name}
                                  className="h-9 w-9 rounded-lg object-cover"
                                />
                              ) : (
                                <Package className="h-4 w-4 text-muted-foreground/40" />
                              )}
                            </div>
                            <div>
                              <p className="text-sm font-medium">{product.name}</p>
                              <p className="text-xs text-muted-foreground">
                                {product.unit}
                              </p>
                            </div>
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <span className="text-sm font-mono">{product.sku}</span>
                        </td>
                        <td className="px-4 py-3">
                          <span className="text-sm">
                            {getCategoryName(product.category_id)}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-right">
                          <span className="text-sm font-medium">
                            {formatCurrency(product.unit_price)}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-right">
                          <span className="text-sm text-muted-foreground">
                            {formatCurrency(product.cost_price)}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-right">
                          <span className="text-sm">{product.min_stock}</span>
                        </td>
                        <td className="px-4 py-3 text-center">
                          <Badge
                            className={cn(
                              "text-[10px] px-2 py-0",
                              product.is_active
                                ? "bg-green-100 text-green-700 border-green-200"
                                : "bg-gray-100 text-gray-600 border-gray-200"
                            )}
                          >
                            {product.is_active ? "Active" : "Inactive"}
                          </Badge>
                        </td>
                        <td className="px-4 py-3 text-right">
                          <div className="flex items-center justify-end gap-1">
                            {canManageProducts && (
                              <>
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  className="h-8 w-8"
                                  onClick={() => openEditDialog(product)}
                                >
                                  <Pencil className="h-3.5 w-3.5" />
                                </Button>
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  className="h-8 w-8 text-destructive hover:text-destructive"
                                  onClick={() => handleDelete(product)}
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </Button>
                              </>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="flex items-center justify-between mt-4">
                <p className="text-sm text-muted-foreground">
                  {totalCount} product{totalCount !== 1 ? "s" : ""} total
                </p>
                <div className="flex items-center gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    disabled={page <= 1}
                  >
                    <ChevronLeft className="h-4 w-4" />
                  </Button>
                  <span className="text-sm text-muted-foreground">
                    Page {page} of {totalPages}
                  </span>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                    disabled={page >= totalPages}
                  >
                    <ChevronRight className="h-4 w-4" />
                  </Button>
                </div>
              </div>
            </>
          )}
        </CardContent>
      </Card>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-lg max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>
              {editingProduct ? "Edit Product" : "Add Product"}
            </DialogTitle>
            <DialogDescription>
              {editingProduct
                ? "Update the product details below."
                : "Fill in the details to add a new product."}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-2">
            <div className="space-y-3">
              <ImageUploader
                value={editingProduct?.image_url}
                file={imageFile}
                onChange={(file) => {
                  setImageFile(file)
                  if (file) setImageRemoved(false)
                }}
                onRemove={() => {
                  setImageFile(null)
                  setImageRemoved(true)
                }}
                disabled={saving}
              />
              <Button
                type="button"
                variant="outline"
                className="w-full"
                onClick={() => setImageCaptureOpen(true)}
                disabled={saving}
              >
                <Camera className="h-4 w-4 mr-2" />
                Take Product Photo
              </Button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="col-span-1 sm:col-span-2 space-y-1.5">
                <Label htmlFor="name">Product Name *</Label>
                <Input
                  id="name"
                  value={formData.name}
                  onChange={(e) =>
                    setFormData({ ...formData, name: e.target.value })
                  }
                  placeholder="e.g. Tusker Beer"
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="sku">SKU *</Label>
                <Input
                  id="sku"
                  value={formData.sku}
                  onChange={(e) =>
                    setFormData({ ...formData, sku: e.target.value })
                  }
                  placeholder="e.g. TB-001"
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="barcode">Barcode</Label>
                <div className="flex gap-2">
                  <Input
                    id="barcode"
                    value={formData.barcode}
                    onChange={(e) =>
                      setFormData({ ...formData, barcode: e.target.value })
                    }
                    placeholder="Optional"
                    className="flex-1"
                  />
                  <Button
                    type="button"
                    variant="outline"
                    size="icon"
                    onClick={() => setScannerOpen(true)}
                    title="Scan barcode"
                  >
                    <ScanBarcode className="h-4 w-4" />
                  </Button>
                </div>
              </div>

              <div className="col-span-1 sm:col-span-2 space-y-1.5">
                <Label htmlFor="description">Description</Label>
                <Textarea
                  id="description"
                  value={formData.description}
                  onChange={(e) =>
                    setFormData({ ...formData, description: e.target.value })
                  }
                  placeholder="Optional description"
                  rows={2}
                />
              </div>

              <div className="space-y-1.5">
                <Label>Category</Label>
                <Select
                  value={formData.category_id}
                  onValueChange={(val) =>
                    setFormData({ ...formData, category_id: val })
                  }
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Select category" />
                  </SelectTrigger>
                  <SelectContent>
                    {categories.map((cat) => (
                      <SelectItem key={cat.id} value={cat.id}>
                        {cat.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label>Unit</Label>
                <Select
                  value={formData.unit}
                  onValueChange={(val) =>
                    setFormData({ ...formData, unit: val })
                  }
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {PRODUCT_UNITS.map((unit) => (
                      <SelectItem key={unit} value={unit}>
                        {unit}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="unit_price">Selling Price (KES) *</Label>
                <Input
                  id="unit_price"
                  type="number"
                  min="0"
                  step="0.01"
                  value={formData.unit_price || ""}
                  onChange={(e) =>
                    setFormData({
                      ...formData,
                      unit_price: parseFloat(e.target.value) || 0,
                    })
                  }
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="cost_price">Cost Price (KES) *</Label>
                <Input
                  id="cost_price"
                  type="number"
                  min="0"
                  step="0.01"
                  value={formData.cost_price || ""}
                  onChange={(e) =>
                    setFormData({
                      ...formData,
                      cost_price: parseFloat(e.target.value) || 0,
                    })
                  }
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="tax_rate">Tax Rate (%)</Label>
                <Input
                  id="tax_rate"
                  type="number"
                  min="0"
                  max="100"
                  step="0.5"
                  value={formData.tax_rate}
                  onChange={(e) =>
                    setFormData({
                      ...formData,
                      tax_rate: parseFloat(e.target.value) || 0,
                    })
                  }
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="min_stock">Min Stock</Label>
                <Input
                  id="min_stock"
                  type="number"
                  min="0"
                  value={formData.min_stock}
                  onChange={(e) =>
                    setFormData({
                      ...formData,
                      min_stock: parseInt(e.target.value) || 0,
                    })
                  }
                />
              </div>
            </div>

            <div className="flex items-center justify-between rounded-lg border p-3">
              <div className="space-y-0.5">
                <Label className="text-sm">Track Stock</Label>
                <p className="text-xs text-muted-foreground">
                  Monitor inventory levels for this product
                </p>
              </div>
              <button
                type="button"
                onClick={() =>
                  setFormData({ ...formData, track_stock: !formData.track_stock })
                }
                className={cn(
                  "relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors",
                  formData.track_stock ? "bg-primary" : "bg-input"
                )}
              >
                <span
                  className={cn(
                    "pointer-events-none block h-4 w-4 rounded-full bg-background shadow-lg ring-0 transition-transform",
                    formData.track_stock ? "translate-x-4" : "translate-x-0"
                  )}
                />
              </button>
            </div>

            <div className="flex items-center justify-between rounded-lg border p-3">
              <div className="space-y-0.5">
                <Label className="text-sm">Active</Label>
                <p className="text-xs text-muted-foreground">
                  Product is available for sale
                </p>
              </div>
              <button
                type="button"
                onClick={() =>
                  setFormData({ ...formData, is_active: !formData.is_active })
                }
                className={cn(
                  "relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors",
                  formData.is_active ? "bg-primary" : "bg-input"
                )}
              >
                <span
                  className={cn(
                    "pointer-events-none block h-4 w-4 rounded-full bg-background shadow-lg ring-0 transition-transform",
                    formData.is_active ? "translate-x-4" : "translate-x-0"
                  )}
                />
              </button>
            </div>
          </div>

          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setDialogOpen(false)}
              disabled={saving}
            >
              Cancel
            </Button>
            <Button onClick={handleSave} disabled={saving}>
              {saving ? (
                <span className="flex items-center gap-2">
                  <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-primary-foreground border-t-transparent" />
                  Saving...
                </span>
              ) : editingProduct ? (
                "Update Product"
              ) : (
                "Create Product"
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <BarcodeScanner
        open={scannerOpen}
        onOpenChange={setScannerOpen}
        onScan={handleBarcodeScan}
        title="Scan Product Barcode"
        description="Point your camera at a product barcode"
      />

      <ProductImageCapture
        open={imageCaptureOpen}
        onOpenChange={setImageCaptureOpen}
        onCapture={handleImageCapture}
        productId={editingProduct?.id || crypto.randomUUID()}
      />
    </div>
  )
}
