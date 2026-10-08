import { createClient } from "@/lib/supabase/client"

const STORAGE_BUCKET = "product-images"
const MAX_FILE_SIZE = 10 * 1024 * 1024
const MAX_DIMENSION = 800
const TARGET_QUALITY = 0.8
const MIN_QUALITY = 0.3
const TARGET_MAX_BYTES = 150 * 1024

const ALLOWED_TYPES = ["image/jpeg", "image/png", "image/webp"]
const ALLOWED_EXTENSIONS = [".jpg", ".jpeg", ".png", ".webp"]

export interface ImageMetadata {
  url: string
  path: string
  provider: string
  mimeType: string
  size: number
  width: number
  height: number
}

export interface UploadResult {
  url: string
  path: string
  mimeType: string
  size: number
  width: number
  height: number
}

export interface ImageStorageProvider {
  upload(file: File, path: string): Promise<{ url: string }>
  delete(path: string): Promise<void>
  getPublicUrl(path: string): string
}

export function validateImageFile(file: File): { valid: boolean; error?: string } {
  if (!ALLOWED_TYPES.includes(file.type)) {
    const ext = file.name.toLowerCase().slice(file.name.lastIndexOf("."))
    if (!ALLOWED_EXTENSIONS.includes(ext)) {
      return { valid: false, error: "Only JPG, PNG, and WebP images are allowed" }
    }
  }

  if (file.size > MAX_FILE_SIZE) {
    return { valid: false, error: "Image must be smaller than 10 MB" }
  }

  return { valid: true }
}

export function optimizeImage(
  file: File,
  options: {
    maxWidth?: number
    maxHeight?: number
    quality?: number
  } = {}
): Promise<{ file: File; width: number; height: number }> {
  const maxWidth = options.maxWidth ?? MAX_DIMENSION
  const maxHeight = options.maxHeight ?? MAX_DIMENSION
  const startQuality = options.quality ?? TARGET_QUALITY

  return new Promise((resolve, reject) => {
    const img = new Image()
    const blobUrl = URL.createObjectURL(file)

    img.onload = () => {
      URL.revokeObjectURL(blobUrl)

      let { width, height } = img

      if (width > maxWidth || height > maxHeight) {
        const ratio = Math.min(maxWidth / width, maxHeight / height)
        width = Math.round(width * ratio)
        height = Math.round(height * ratio)
      }

      const canvas = document.createElement("canvas")
      canvas.width = width
      canvas.height = height

      const ctx = canvas.getContext("2d")
      if (!ctx) {
        reject(new Error("Failed to get canvas context"))
        return
      }

      ctx.drawImage(img, 0, 0, width, height)

      const outputType = file.type === "image/png" ? "image/png" : "image/webp"
      const ext = outputType === "image/png" ? ".png" : ".webp"

      const tryExport = (quality: number) => {
        canvas.toBlob(
          (blob) => {
            if (!blob) {
              reject(new Error("Failed to export image"))
              return
            }

            if (blob.size > TARGET_MAX_BYTES && quality > MIN_QUALITY && outputType !== "image/png") {
              tryExport(Math.max(quality - 0.1, MIN_QUALITY))
              return
            }

            const baseName = file.name.replace(/\.[^.]+$/, "")
            const optimizedFile = new File([blob], `${baseName}${ext}`, {
              type: outputType,
              lastModified: Date.now(),
            })

            resolve({ file: optimizedFile, width, height })
          },
          outputType,
          quality
        )
      }

      tryExport(startQuality)
    }

    img.onerror = () => {
      URL.revokeObjectURL(blobUrl)
      reject(new Error("Failed to load image"))
    }

    img.src = blobUrl
  })
}

class SupabaseImageProvider implements ImageStorageProvider {
  async upload(file: File, path: string): Promise<{ url: string }> {
    const supabase = createClient()

    const { error: uploadError } = await supabase.storage
      .from(STORAGE_BUCKET)
      .upload(path, file, {
        contentType: file.type,
        upsert: true,
      })

    if (uploadError) {
      throw new Error(`Upload failed: ${uploadError.message}`)
    }

    const { data } = supabase.storage
      .from(STORAGE_BUCKET)
      .getPublicUrl(path)

    return { url: data.publicUrl }
  }

  async delete(path: string): Promise<void> {
    const supabase = createClient()

    const { error } = await supabase.storage
      .from(STORAGE_BUCKET)
      .remove([path])

    if (error) {
      throw new Error(`Delete failed: ${error.message}`)
    }
  }

  getPublicUrl(path: string): string {
    const supabase = createClient()
    const { data } = supabase.storage
      .from(STORAGE_BUCKET)
      .getPublicUrl(path)
    return data.publicUrl
  }
}

export class ImageStorageService {
  constructor(private provider: ImageStorageProvider) {}

  async uploadImage(
    file: File,
    businessId: string,
    productId: string
  ): Promise<UploadResult> {
    const validation = validateImageFile(file)
    if (!validation.valid) {
      throw new Error(validation.error)
    }

    const optimized = await optimizeImage(file)

    const ext = optimized.file.name.split(".").pop() ?? "webp"
    const path = `${businessId}/${productId}/product.${ext}`

    const result = await this.provider.upload(optimized.file, path)

    return {
      url: result.url,
      path,
      mimeType: optimized.file.type,
      size: optimized.file.size,
      width: optimized.width,
      height: optimized.height,
    }
  }

  async replaceImage(
    file: File,
    businessId: string,
    productId: string,
    oldPath?: string | null
  ): Promise<UploadResult> {
    const result = await this.uploadImage(file, businessId, productId)

    if (oldPath && oldPath !== result.path) {
      try {
        await this.provider.delete(oldPath)
      } catch {
        console.warn("Failed to delete old image:", oldPath)
      }
    }

    return result
  }

  async deleteImage(path: string): Promise<void> {
    await this.provider.delete(path)
  }

  getImageUrl(path: string): string {
    return this.provider.getPublicUrl(path)
  }

  extractPathFromUrl(url: string): string | null {
    const marker = `/storage/v1/object/public/${STORAGE_BUCKET}/`
    const idx = url.indexOf(marker)
    if (idx === -1) return null
    return url.slice(idx + marker.length)
  }
}

export function createImageStorageService(): ImageStorageService {
  const provider = process.env.NEXT_PUBLIC_IMAGE_STORAGE_PROVIDER ?? "supabase"

  switch (provider) {
    case "supabase":
      return new ImageStorageService(new SupabaseImageProvider())
    default:
      return new ImageStorageService(new SupabaseImageProvider())
  }
}
