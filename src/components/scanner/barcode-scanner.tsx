"use client"

import { useEffect, useRef, useState, useCallback } from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog"
import { Camera, CameraOff, X, Keyboard, RotateCcw, Zap, ZapOff } from "lucide-react"

type ScannerState = "idle" | "requesting" | "scanning" | "denied" | "unavailable" | "error"

interface BarcodeScannerProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  onScan: (barcode: string) => void
  title?: string
  description?: string
}

export function normalizeBarcode(raw: string): string {
  let cleaned = raw.trim()
  cleaned = cleaned.replace(/[\s\-]/g, "")
  return cleaned
}

export function isValidBarcode(barcode: string): boolean {
  if (!barcode || barcode.length < 1) return false
  if (barcode.length > 20) return false
  return true
}

export function BarcodeScanner({
  open,
  onOpenChange,
  onScan,
  title = "Scan Barcode",
  description = "Point your camera at a barcode",
}: BarcodeScannerProps) {
  const videoRef = useRef<HTMLVideoElement>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const scanIntervalRef = useRef<NodeJS.Timeout | null>(null)
  const lastScanRef = useRef<string>("")
  const lastScanTimeRef = useRef<number>(0)

  const [state, setState] = useState<ScannerState>("idle")
  const [manualMode, setManualMode] = useState(false)
  const [manualBarcode, setManualBarcode] = useState("")
  const [facingMode, setFacingMode] = useState<"environment" | "user">("environment")
  const [torchEnabled, setTorchEnabled] = useState(false)
  const [hasTorch, setHasTorch] = useState(false)
  const [detectedBarcode, setDetectedBarcode] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const stopCamera = useCallback(() => {
    if (scanIntervalRef.current) {
      clearInterval(scanIntervalRef.current)
      scanIntervalRef.current = null
    }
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
    setState("requesting")
    setError(null)

    try {
      const constraints: MediaStreamConstraints = {
        video: {
          facingMode,
          width: { ideal: 1280 },
          height: { ideal: 720 },
        },
        audio: false,
      }

      const stream = await navigator.mediaDevices.getUserMedia(constraints)
      streamRef.current = stream

      if (videoRef.current) {
        videoRef.current.srcObject = stream
        await videoRef.current.play()
      }

      const videoTrack = stream.getVideoTracks()[0]
      const capabilities = videoTrack.getCapabilities?.() as any
      setHasTorch(capabilities?.torch === true)

      setState("scanning")
      startScanning()
    } catch (err: any) {
      if (err.name === "NotAllowedError" || err.name === "PermissionDeniedError") {
        setState("denied")
        setError("Camera access denied. Please allow camera access in your browser settings.")
      } else if (err.name === "NotFoundError" || err.name === "DevicesNotFoundError") {
        setState("unavailable")
        setError("No camera found on this device.")
      } else if (err.name === "NotReadableError" || err.name === "TrackStartError") {
        setState("error")
        setError("Camera is already in use by another application.")
      } else {
        setState("error")
        setError(err.message || "Failed to access camera")
      }
    }
  }, [facingMode, stopCamera])

  const startScanning = useCallback(() => {
    if (scanIntervalRef.current) {
      clearInterval(scanIntervalRef.current)
    }

    scanIntervalRef.current = setInterval(async () => {
      if (!videoRef.current || videoRef.current.readyState < 2) return

      try {
        if ("BarcodeDetector" in window) {
          const detector = new (window as any).BarcodeDetector({
            formats: ["ean_13", "ean_8", "upc_a", "upc_e", "code_128", "code_39", "itf", "qr_code"],
          })
          const barcodes = await detector.detect(videoRef.current)
          if (barcodes.length > 0) {
            handleBarcodeDetected(barcodes[0].rawValue)
          }
        } else {
          const canvas = document.createElement("canvas")
          const ctx = canvas.getContext("2d")
          if (!ctx || !videoRef.current) return

          canvas.width = videoRef.current.videoWidth
          canvas.height = videoRef.current.videoHeight
          ctx.drawImage(videoRef.current, 0, 0)

          const { BrowserMultiFormatReader } = await import("@zxing/browser")
          const reader = new BrowserMultiFormatReader()
          const result = reader.decodeFromCanvas(canvas)
          if (result) {
            handleBarcodeDetected(result.getText())
          }
        }
      } catch {
        // No barcode found in this frame, continue scanning
      }
    }, 300)
  }, [])

  const handleBarcodeDetected = useCallback(
    (raw: string) => {
      const normalized = normalizeBarcode(raw)
      if (!normalized || !isValidBarcode(normalized)) return

      const now = Date.now()
      if (normalized === lastScanRef.current && now - lastScanTimeRef.current < 2000) {
        return
      }

      lastScanRef.current = normalized
      lastScanTimeRef.current = now
      setDetectedBarcode(normalized)

      try {
        if (navigator.vibrate) {
          navigator.vibrate(100)
        }
      } catch {}

      setTimeout(() => {
        onScan(normalized)
        handleClose()
      }, 500)
    },
    [onScan]
  )

  const handleManualSubmit = useCallback(() => {
    const normalized = normalizeBarcode(manualBarcode)
    if (!normalized || !isValidBarcode(normalized)) {
      setError("Please enter a valid barcode")
      return
    }
    onScan(normalized)
    handleClose()
  }, [manualBarcode, onScan])

  const toggleTorch = useCallback(async () => {
    if (!streamRef.current) return
    const videoTrack = streamRef.current.getVideoTracks()[0]
    try {
      await videoTrack.applyConstraints({
        advanced: [{ torch: !torchEnabled } as any],
      })
      setTorchEnabled(!torchEnabled)
    } catch {}
  }, [torchEnabled])

  const toggleCamera = useCallback(() => {
    setFacingMode((prev) => (prev === "environment" ? "user" : "environment"))
  }, [])

  const handleClose = useCallback(() => {
    stopCamera()
    setState("idle")
    setManualMode(false)
    setManualBarcode("")
    setDetectedBarcode(null)
    setError(null)
    setTorchEnabled(false)
    lastScanRef.current = ""
    lastScanTimeRef.current = 0
    onOpenChange(false)
  }, [stopCamera, onOpenChange])

  useEffect(() => {
    if (open && !manualMode) {
      startCamera()
    }
    return () => {
      stopCamera()
    }
  }, [open, facingMode])

  useEffect(() => {
    if (!open) {
      stopCamera()
      setState("idle")
      setManualMode(false)
      setManualBarcode("")
      setDetectedBarcode(null)
      setError(null)
    }
  }, [open, stopCamera])

  return (
    <Dialog open={open} onOpenChange={handleClose}>
      <DialogContent className="sm:max-w-md max-h-[90vh] overflow-hidden flex flex-col">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>

        {!manualMode ? (
          <div className="space-y-4">
            <div className="relative aspect-video bg-black rounded-lg overflow-hidden">
              <video
                ref={videoRef}
                className="w-full h-full object-cover"
                playsInline
                muted
                autoPlay
              />

              {state === "scanning" && (
                <div className="absolute inset-0 flex items-center justify-center">
                  <div className="w-3/4 h-1/3 border-2 border-white/50 rounded-lg relative">
                    <div className="absolute top-0 left-0 w-6 h-6 border-t-4 border-l-4 border-green-400 rounded-tl-lg" />
                    <div className="absolute top-0 right-0 w-6 h-6 border-t-4 border-r-4 border-green-400 rounded-tr-lg" />
                    <div className="absolute bottom-0 left-0 w-6 h-6 border-b-4 border-l-4 border-green-400 rounded-bl-lg" />
                    <div className="absolute bottom-0 right-0 w-6 h-6 border-b-4 border-r-4 border-green-400 rounded-br-lg" />
                    <div className="absolute inset-x-0 top-1/2 h-0.5 bg-green-400/50 animate-pulse" />
                  </div>
                </div>
              )}

              {state === "requesting" && (
                <div className="absolute inset-0 flex items-center justify-center bg-black/80">
                  <div className="text-center text-white">
                    <Camera className="h-8 w-8 mx-auto mb-2 animate-pulse" />
                    <p className="text-sm">Requesting camera access...</p>
                  </div>
                </div>
              )}

              {state === "denied" && (
                <div className="absolute inset-0 flex items-center justify-center bg-black/80">
                  <div className="text-center text-white px-4">
                    <CameraOff className="h-8 w-8 mx-auto mb-2" />
                    <p className="text-sm font-medium">Camera Access Denied</p>
                    <p className="text-xs text-white/70 mt-1">
                      Please allow camera access in your browser settings to scan barcodes.
                    </p>
                  </div>
                </div>
              )}

              {state === "unavailable" && (
                <div className="absolute inset-0 flex items-center justify-center bg-black/80">
                  <div className="text-center text-white px-4">
                    <CameraOff className="h-8 w-8 mx-auto mb-2" />
                    <p className="text-sm font-medium">No Camera Found</p>
                    <p className="text-xs text-white/70 mt-1">
                      This device does not have a camera. Use manual entry instead.
                    </p>
                  </div>
                </div>
              )}

              {state === "error" && (
                <div className="absolute inset-0 flex items-center justify-center bg-black/80">
                  <div className="text-center text-white px-4">
                    <CameraOff className="h-8 w-8 mx-auto mb-2" />
                    <p className="text-sm font-medium">Camera Error</p>
                    <p className="text-xs text-white/70 mt-1">{error}</p>
                  </div>
                </div>
              )}

              {detectedBarcode && (
                <div className="absolute inset-x-0 bottom-0 bg-green-600/90 text-white text-center py-2">
                  <p className="text-sm font-medium">Barcode detected: {detectedBarcode}</p>
                </div>
              )}
            </div>

            <div className="flex items-center gap-2">
              {state === "scanning" && (
                <>
                  <Button
                    variant="outline"
                    size="icon"
                    onClick={toggleCamera}
                    title="Switch camera"
                  >
                    <RotateCcw className="h-4 w-4" />
                  </Button>
                  {hasTorch && (
                    <Button
                      variant="outline"
                      size="icon"
                      onClick={toggleTorch}
                      title={torchEnabled ? "Turn off flash" : "Turn on flash"}
                    >
                      {torchEnabled ? (
                        <ZapOff className="h-4 w-4" />
                      ) : (
                        <Zap className="h-4 w-4" />
                      )}
                    </Button>
                  )}
                </>
              )}
              <Button
                variant="outline"
                className="flex-1"
                onClick={() => {
                  stopCamera()
                  setManualMode(true)
                }}
              >
                <Keyboard className="h-4 w-4 mr-2" />
                Enter Manually
              </Button>
              <Button variant="outline" onClick={handleClose}>
                Cancel
              </Button>
            </div>

            {error && state !== "denied" && state !== "unavailable" && state !== "error" && (
              <p className="text-sm text-destructive">{error}</p>
            )}
          </div>
        ) : (
          <div className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="manual-barcode">Enter Barcode</Label>
              <Input
                id="manual-barcode"
                placeholder="e.g. 5901234123457"
                value={manualBarcode}
                onChange={(e) => setManualBarcode(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") handleManualSubmit()
                }}
                autoFocus
              />
              <p className="text-xs text-muted-foreground">
                Type or paste the barcode number from the product
              </p>
            </div>

            {error && <p className="text-sm text-destructive">{error}</p>}

            <div className="flex gap-2">
              <Button
                variant="outline"
                className="flex-1"
                onClick={() => {
                  setManualMode(false)
                  setError(null)
                  startCamera()
                }}
              >
                <Camera className="h-4 w-4 mr-2" />
                Use Camera
              </Button>
              <Button className="flex-1" onClick={handleManualSubmit}>
                Search
              </Button>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}
