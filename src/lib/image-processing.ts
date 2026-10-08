"use client"

export interface ProcessedImage {
  main: File
  thumbnail: File
  width: number
  height: number
  thumbnailWidth: number
  thumbnailHeight: number
}

const MAIN_MAX_SIZE = 800
const THUMB_MAX_SIZE = 200
const MAIN_QUALITY = 0.85
const THUMB_QUALITY = 0.7
const MIN_QUALITY = 0.3

function loadImage(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    const blobUrl = URL.createObjectURL(file)
    img.onload = () => {
      URL.revokeObjectURL(blobUrl)
      resolve(img)
    }
    img.onerror = () => {
      URL.revokeObjectURL(blobUrl)
      reject(new Error("Failed to load image"))
    }
    img.src = blobUrl
  })
}

function resizeImage(
  img: HTMLImageElement,
  maxSize: number
): { canvas: HTMLCanvasElement; width: number; height: number } {
  let width = img.naturalWidth
  let height = img.naturalHeight

  if (width > maxSize || height > maxSize) {
    const ratio = Math.min(maxSize / width, maxSize / height)
    width = Math.round(width * ratio)
    height = Math.round(height * ratio)
  }

  const canvas = document.createElement("canvas")
  canvas.width = width
  canvas.height = height

  const ctx = canvas.getContext("2d")!
  ctx.drawImage(img, 0, 0, width, height)

  return { canvas, width, height }
}

function detectBackgroundColor(canvas: HTMLCanvasElement): { r: number; g: number; b: number } {
  const ctx = canvas.getContext("2d")!
  const w = canvas.width
  const h = canvas.height

  const samples: { r: number; g: number; b: number }[] = []

  const sampleSize = Math.max(5, Math.round(Math.min(w, h) * 0.02))

  for (let x = 0; x < sampleSize; x++) {
    for (let y = 0; y < sampleSize; y++) {
      const pixel = ctx.getImageData(x, y, 1, 1).data
      samples.push({ r: pixel[0], g: pixel[1], b: pixel[2] })
    }
    for (let y = h - sampleSize; y < h; y++) {
      const pixel = ctx.getImageData(x, y, 1, 1).data
      samples.push({ r: pixel[0], g: pixel[1], b: pixel[2] })
    }
  }

  for (let x = w - sampleSize; x < w; x++) {
    for (let y = 0; y < sampleSize; y++) {
      const pixel = ctx.getImageData(x, y, 1, 1).data
      samples.push({ r: pixel[0], g: pixel[1], b: pixel[2] })
    }
    for (let y = h - sampleSize; y < h; y++) {
      const pixel = ctx.getImageData(x, y, 1, 1).data
      samples.push({ r: pixel[0], g: pixel[1], b: pixel[2] })
    }
  }

  const avgR = Math.round(samples.reduce((sum, s) => sum + s.r, 0) / samples.length)
  const avgG = Math.round(samples.reduce((sum, s) => sum + s.g, 0) / samples.length)
  const avgB = Math.round(samples.reduce((sum, s) => sum + s.b, 0) / samples.length)

  return { r: avgR, g: avgG, b: avgB }
}

function colorDistance(
  r1: number, g1: number, b1: number,
  r2: number, g2: number, b2: number
): number {
  return Math.sqrt(
    Math.pow(r1 - r2, 2) +
    Math.pow(g1 - g2, 2) +
    Math.pow(b1 - b2, 2)
  )
}

function removeBackground(canvas: HTMLCanvasElement): HTMLCanvasElement {
  return canvas
}

function cropWhitespace(
  canvas: HTMLCanvasElement
): HTMLCanvasElement {
  const ctx = canvas.getContext("2d")!
  const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height)
  const data = imageData.data

  let top = canvas.height
  let bottom = 0
  let left = canvas.width
  let right = 0

  const threshold = 250

  for (let y = 0; y < canvas.height; y++) {
    for (let x = 0; x < canvas.width; x++) {
      const idx = (y * canvas.width + x) * 4
      const r = data[idx]
      const g = data[idx + 1]
      const b = data[idx + 2]
      const a = data[idx + 3]

      if (a > 0 && (r < threshold || g < threshold || b < threshold)) {
        top = Math.min(top, y)
        bottom = Math.max(bottom, y)
        left = Math.min(left, x)
        right = Math.max(right, x)
      }
    }
  }

  if (top >= bottom || left >= right) {
    return canvas
  }

  const padding = Math.round(Math.min(canvas.width, canvas.height) * 0.03)
  top = Math.max(0, top - padding)
  bottom = Math.min(canvas.height, bottom + padding)
  left = Math.max(0, left - padding)
  right = Math.min(canvas.width, right + padding)

  const croppedWidth = right - left
  const croppedHeight = bottom - top

  const croppedCanvas = document.createElement("canvas")
  croppedCanvas.width = croppedWidth
  croppedCanvas.height = croppedHeight

  const croppedCtx = croppedCanvas.getContext("2d")!
  croppedCtx.fillStyle = "#FFFFFF"
  croppedCtx.fillRect(0, 0, croppedWidth, croppedHeight)
  croppedCtx.drawImage(
    canvas,
    left,
    top,
    croppedWidth,
    croppedHeight,
    0,
    0,
    croppedWidth,
    croppedHeight
  )

  return croppedCanvas
}

function canvasToFile(
  canvas: HTMLCanvasElement,
  filename: string,
  quality: number
): Promise<File> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          reject(new Error("Failed to export image"))
          return
        }
        const file = new File([blob], filename, {
          type: "image/webp",
          lastModified: Date.now(),
        })
        resolve(file)
      },
      "image/webp",
      quality
    )
  })
}

function tryCompress(
  canvas: HTMLCanvasElement,
  filename: string,
  startQuality: number,
  minQuality: number
): Promise<File> {
  return new Promise((resolve, reject) => {
    const tryExport = (quality: number) => {
      canvas.toBlob(
        (blob) => {
          if (!blob) {
            reject(new Error("Failed to export image"))
            return
          }

          const targetBytes = canvas.width > THUMB_MAX_SIZE ? 200 * 1024 : 50 * 1024

          if (blob.size > targetBytes && quality > minQuality) {
            tryExport(Math.max(quality - 0.05, minQuality))
            return
          }

          const file = new File([blob], filename, {
            type: "image/webp",
            lastModified: Date.now(),
          })
          resolve(file)
        },
        "image/webp",
        quality
      )
    }

    tryExport(startQuality)
  })
}

export async function processProductImage(
  file: File,
  productId: string
): Promise<ProcessedImage> {
  const img = await loadImage(file)

  const initialResized = resizeImage(img, MAIN_MAX_SIZE * 2)

  const bgRemoved = removeBackground(initialResized.canvas)

  const cropped = cropWhitespace(bgRemoved)

  const mainResized = resizeImage(
    await loadImage(await canvasToFile(cropped, "temp.webp", 1)),
    MAIN_MAX_SIZE
  )

  const mainFile = await tryCompress(
    mainResized.canvas,
    `${productId}-main.webp`,
    MAIN_QUALITY,
    MIN_QUALITY
  )

  const thumbResized = resizeImage(
    await loadImage(await canvasToFile(cropped, "temp.webp", 1)),
    THUMB_MAX_SIZE
  )

  const thumbFile = await tryCompress(
    thumbResized.canvas,
    `${productId}-thumb.webp`,
    THUMB_QUALITY,
    MIN_QUALITY
  )

  return {
    main: mainFile,
    thumbnail: thumbFile,
    width: mainResized.width,
    height: mainResized.height,
    thumbnailWidth: thumbResized.width,
    thumbnailHeight: thumbResized.height,
  }
}

export function captureFromVideo(
  video: HTMLVideoElement
): File | null {
  if (!video || video.readyState < 2) return null

  const canvas = document.createElement("canvas")
  canvas.width = video.videoWidth
  canvas.height = video.videoHeight

  const ctx = canvas.getContext("2d")!
  ctx.drawImage(video, 0, 0)

  const dataUrl = canvas.toDataURL("image/jpeg", 0.9)
  const byteString = atob(dataUrl.split(",")[1])
  const mimeType = dataUrl.split(",")[0].split(":")[1].split(";")[0]

  const ab = new ArrayBuffer(byteString.length)
  const ia = new Uint8Array(ab)
  for (let i = 0; i < byteString.length; i++) {
    ia[i] = byteString.charCodeAt(i)
  }

  const blob = new Blob([ab], { type: mimeType })
  return new File([blob], "camera-capture.jpg", { type: mimeType })
}

export function selectFromFile(): Promise<File | null> {
  return new Promise((resolve) => {
    const input = document.createElement("input")
    input.type = "file"
    input.accept = "image/jpeg,image/png,image/webp"
    input.onchange = () => {
      resolve(input.files?.[0] || null)
    }
    input.oncancel = () => {
      resolve(null)
    }
    input.click()
  })
}
