"use client"

import { useState, useRef, useCallback, useEffect } from "react"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog"
import { Camera, ImagePlus, Loader2, X, RotateCcw, Check } from "lucide-react"
import { captureFromVideo, selectFromFile, processProductImage, type ProcessedImage } from "@/lib/image-processing"
import toast from "react-hot-toast"
import { resolveClientErrorMessage } from "@/lib/user-messages"
import { getFriendlyErrorMessage } from "@/lib/user-messages"

export type { ProcessedImage }

type CaptureState = "idle" | "camera" | "processing" | "preview" | "done"

interface ProductImageCaptureProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  onCapture: (image: ProcessedImage) => void
  productId: string
}

export function ProductImageCapture({
  open,
  onOpenChange,
  onCapture,
  productId,
}: ProductImageCaptureProps) {
  const videoRef = useRef<HTMLVideoElement>(null)
  const streamRef = useRef<MediaStream | null>(null)

  const [state, setState] = useState<CaptureState>("idle")
  const [preview, setPreview] = useState<string | null>(null)
  const [processing, setProcessing] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [capturedImage, setCapturedImage] = useState<File | null>(null)

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop())
      streamRef.current = null
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null
    }
  }, [])

  const startCamera = useCallback(async () => {
    stopCamera()
    setState("camera")
    setError(null)

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: "environment",
          width: { ideal: 1280 },
          height: { ideal: 960 },
        },
        audio: false,
      })

      streamRef.current = stream

      if (videoRef.current) {
        videoRef.current.srcObject = stream
        await videoRef.current.play()
      }
    } catch (err: any) {
      if (err.name === "NotAllowedError") {
        setError("Camera access denied. Please allow camera access in your browser settings.")
      } else {
        setError(err.message || "Failed to access camera")
      }
      setState("idle")
    }
  }, [stopCamera])

  const handleCapture = useCallback(async () => {
    if (!videoRef.current) return

    const file = captureFromVideo(videoRef.current)
    if (!file) {
      toast.error("Failed to capture image")
      return
    }

    stopCamera()
    setProcessing(true)
    setState("processing")

    try {
      const processed = await processProductImage(file, productId)
      setCapturedImage(file)
      setPreview(URL.createObjectURL(processed.main))
      setState("preview")
    } catch (err: any) {
      toast.error(getFriendlyErrorMessage("IMAGE_UPLOAD_FAILED"))
      setState("idle")
    } finally {
      setProcessing(false)
    }
  }, [productId, stopCamera])

  const handleFileSelect = useCallback(async () => {
    const file = await selectFromFile()
    if (!file) return

    setProcessing(true)
    setState("processing")

    try {
      const processed = await processProductImage(file, productId)
      setCapturedImage(file)
      setPreview(URL.createObjectURL(processed.main))
      setState("preview")
    } catch (err: any) {
      toast.error(resolveClientErrorMessage(err, "IMAGE_UPLOAD_FAILED"))
      setState("idle")
    } finally {
      setProcessing(false)
    }
  }, [productId])

  const handleClose = useCallback(() => {
    stopCamera()
    if (preview) {
      URL.revokeObjectURL(preview)
    }
    setState("idle")
    setPreview(null)
    setCapturedImage(null)
    setError(null)
    setProcessing(false)
    onOpenChange(false)
  }, [stopCamera, preview, onOpenChange])

  const handleConfirm = useCallback(async () => {
    if (!capturedImage) return

    setProcessing(true)

    try {
      const processed = await processProductImage(capturedImage, productId)
      onCapture(processed)
      handleClose()
    } catch (err: any) {
      toast.error(resolveClientErrorMessage(err, "IMAGE_UPLOAD_FAILED"))
    } finally {
      setProcessing(false)
    }
  }, [capturedImage, productId, onCapture, handleClose])

  const handleRetake = useCallback(() => {
    if (preview) {
      URL.revokeObjectURL(preview)
    }
    setPreview(null)
    setState("idle")
    startCamera()
  }, [preview, startCamera])

  useEffect(() => {
    if (!open) {
      stopCamera()
      if (preview) {
        URL.revokeObjectURL(preview)
      }
      setState("idle")
      setPreview(null)
      setCapturedImage(null)
      setError(null)
    }
  }, [open, stopCamera])

  return (
    <Dialog open={open} onOpenChange={handleClose}>
      <DialogContent className="sm:max-w-md max-h-[90vh] overflow-hidden flex flex-col">
        <DialogHeader>
          <DialogTitle>Product Photo</DialogTitle>
          <DialogDescription>
            Take a photo or choose from gallery
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          {state === "idle" && (
            <div className="space-y-3">
              <Button
                className="w-full h-24 flex flex-col gap-2"
                variant="outline"
                onClick={startCamera}
              >
                <Camera className="h-8 w-8" />
                <span>Take Photo</span>
              </Button>
              <Button
                className="w-full h-24 flex flex-col gap-2"
                variant="outline"
                onClick={handleFileSelect}
              >
                <ImagePlus className="h-8 w-8" />
                <span>Choose from Gallery</span>
              </Button>
              {error && (
                <p className="text-sm text-destructive">{error}</p>
              )}
            </div>
          )}

          {state === "camera" && (
            <div className="space-y-3">
              <div className="relative aspect-[4/3] bg-black rounded-lg overflow-hidden">
                <video
                  ref={videoRef}
                  className="w-full h-full object-cover"
                  playsInline
                  muted
                  autoPlay
                />
                <div className="absolute inset-0 flex items-center justify-center">
                  <div className="w-3/4 h-3/4 border-2 border-white/30 rounded-lg" />
                </div>
              </div>
              <div className="flex gap-2">
                <Button
                  variant="outline"
                  className="flex-1"
                  onClick={() => {
                    stopCamera()
                    setState("idle")
                  }}
                >
                  <X className="h-4 w-4 mr-2" />
                  Cancel
                </Button>
                <Button
                  className="flex-1"
                  onClick={handleCapture}
                >
                  <Camera className="h-4 w-4 mr-2" />
                  Capture
                </Button>
              </div>
            </div>
          )}

          {state === "processing" && (
            <div className="flex flex-col items-center justify-center py-12 space-y-3">
              <Loader2 className="h-8 w-8 animate-spin text-primary" />
              <p className="text-sm text-muted-foreground">Processing image...</p>
            </div>
          )}

          {state === "preview" && preview && (
            <div className="space-y-3">
              <div className="relative aspect-[4/3] bg-gray-100 rounded-lg overflow-hidden">
                <img
                  src={preview}
                  alt="Preview"
                  className="w-full h-full object-contain"
                />
              </div>
              <div className="flex gap-2">
                <Button
                  variant="outline"
                  className="flex-1"
                  onClick={handleRetake}
                >
                  <RotateCcw className="h-4 w-4 mr-2" />
                  Retake
                </Button>
                <Button
                  className="flex-1"
                  onClick={handleConfirm}
                  disabled={processing}
                >
                  {processing ? (
                    <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                  ) : (
                    <Check className="h-4 w-4 mr-2" />
                  )}
                  Use Photo
                </Button>
              </div>
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  )
}
