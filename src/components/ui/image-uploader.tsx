"use client"

import { useState, useRef, useCallback, useEffect } from "react"
import { cn } from "@/lib/utils"
import { validateImageFile } from "@/lib/image-storage"
import { Upload, X } from "lucide-react"
import toast from "react-hot-toast"

interface ImageUploaderProps {
  value?: string | null
  file?: File | null
  onChange: (file: File | null) => void
  onRemove?: () => void
  disabled?: boolean
  className?: string
}

export function ImageUploader({
  value,
  file,
  onChange,
  onRemove,
  disabled = false,
  className,
}: ImageUploaderProps) {
  const [preview, setPreview] = useState<string | null>(value ?? null)
  const [dragActive, setDragActive] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (file) {
      const blobUrl = URL.createObjectURL(file)
      setPreview(blobUrl)
      return () => URL.revokeObjectURL(blobUrl)
    } else if (!value) {
      setPreview(null)
    }
  }, [file, value])

  const handleFile = useCallback(
    (newFile: File) => {
      if (disabled) return

      const validation = validateImageFile(newFile)
      if (!validation.valid) {
        toast.error(validation.error ?? "Invalid file")
        return
      }

      const blobUrl = URL.createObjectURL(newFile)
      setPreview(blobUrl)
      onChange(newFile)
    },
    [disabled, onChange]
  )

  const handleDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault()
      setDragActive(false)
      if (disabled) return

      const droppedFile = e.dataTransfer.files[0]
      if (droppedFile) handleFile(droppedFile)
    },
    [disabled, handleFile]
  )

  const handleDragOver = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault()
      if (!disabled) setDragActive(true)
    },
    [disabled]
  )

  const handleDragLeave = useCallback((e: React.DragEvent) => {
    e.preventDefault()
    setDragActive(false)
  }, [])

  const handleInputChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const selectedFile = e.target.files?.[0]
      if (selectedFile) handleFile(selectedFile)
      e.target.value = ""
    },
    [handleFile]
  )

  const handleRemove = useCallback(() => {
    if (preview && preview.startsWith("blob:")) {
      URL.revokeObjectURL(preview)
    }
    setPreview(null)
    onChange(null)
    onRemove?.()
  }, [preview, onChange, onRemove])

  const handleClick = useCallback(() => {
    if (!disabled) inputRef.current?.click()
  }, [disabled])

  return (
    <div className={cn("space-y-1.5", className)}>
      {preview ? (
        <div className="relative group">
          <div className="h-40 w-full rounded-lg border overflow-hidden bg-muted flex items-center justify-center">
            <img
              src={preview}
              alt="Product preview"
              className="h-full w-full object-contain"
            />
          </div>
          {!disabled && (
            <button
              type="button"
              onClick={handleRemove}
              className="absolute top-2 right-2 h-7 w-7 rounded-full bg-destructive text-destructive-foreground flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity shadow-md"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
      ) : (
        <div
          onDrop={handleDrop}
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onClick={handleClick}
          className={cn(
            "h-40 w-full rounded-lg border-2 border-dashed flex flex-col items-center justify-center gap-2 cursor-pointer transition-colors",
            dragActive
              ? "border-primary bg-primary/5"
              : "border-muted-foreground/25 hover:border-muted-foreground/50 bg-muted/30",
            disabled && "opacity-50 cursor-not-allowed"
          )}
        >
          <div className="h-10 w-10 rounded-full bg-muted flex items-center justify-center">
            <Upload className="h-5 w-5 text-muted-foreground" />
          </div>
          <div className="text-center">
            <p className="text-sm font-medium text-muted-foreground">
              Click or drag image here
            </p>
            <p className="text-xs text-muted-foreground/70 mt-0.5">
              JPG, PNG, WebP — up to 10 MB
            </p>
          </div>
        </div>
      )}
      <input
        ref={inputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        onChange={handleInputChange}
        className="hidden"
        disabled={disabled}
      />
    </div>
  )
}
