"use client"

import { useEffect, useState, useCallback, useRef } from "react"
import { usePathname } from "next/navigation"
import { X, Download, Share, RefreshCw } from "lucide-react"

interface BeforeInstallPromptEvent extends Event {
  readonly platforms: string[]
  readonly userChoice: Promise<{
    outcome: "accepted" | "dismissed"
    platform: string
  }>
  prompt(): Promise<void>
}

declare global {
  interface Window {
    __qcPosDeferredPrompt?: BeforeInstallPromptEvent | null
  }
  interface Navigator {
    standalone?: boolean
  }
}

const INSTALL_SEEN_KEY = "qc-pwa-install-seen"

export function PwaProvider() {
  const pathname = usePathname()
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null)
  const [isIOS, setIsIOS] = useState(false)
  const [isStandalone, setIsStandalone] = useState(true) // Default true until client check
  const [dismissedInSession, setDismissedInSession] = useState(() => {
    if (typeof window === "undefined") return false
    try {
      return window.localStorage.getItem(INSTALL_SEEN_KEY) === "1"
    } catch {
      return false
    }
  })
  const [installing, setInstalling] = useState(false)
  const [isInputFocused, setIsInputFocused] = useState(false)
  const [updateRegistration, setUpdateRegistration] = useState<ServiceWorkerRegistration | null>(null)
  const refreshingRef = useRef(false)

  // Auto-hide install banner when keyboard appears or form inputs are focused
  useEffect(() => {
    if (typeof window === "undefined") return

    const handleFocusIn = (e: FocusEvent) => {
      const target = e.target as HTMLElement | null
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT")
      ) {
        setIsInputFocused(true)
      }
    }

    const handleFocusOut = () => {
      setIsInputFocused(false)
    }

    window.addEventListener("focusin", handleFocusIn)
    window.addEventListener("focusout", handleFocusOut)

    return () => {
      window.removeEventListener("focusin", handleFocusIn)
      window.removeEventListener("focusout", handleFocusOut)
    }
  }, [])

  // 1. Register Service Worker on page load (disabled in development so code changes show immediately)
  useEffect(() => {
    if (typeof window === "undefined" || !("serviceWorker" in navigator)) {
      return
    }

    if (process.env.NODE_ENV === "development") {
      navigator.serviceWorker
        .getRegistrations()
        .then((registrations) => {
          for (const registration of registrations) {
            registration.unregister()
          }
        })
        .catch(() => {})

      if ("caches" in window) {
        caches
          .keys()
          .then((keys) => {
            for (const key of keys) {
              if (key.startsWith("qc-pos-")) {
                caches.delete(key)
              }
            }
          })
          .catch(() => {})
      }
      return
    }

    const registerSw = async () => {
      try {
        const reg = await navigator.serviceWorker.register("/service-worker.js", {
          scope: "/",
          updateViaCache: "none",
        })

        if (reg.waiting) {
          setUpdateRegistration(reg)
        }

        reg.addEventListener("updatefound", () => {
          const newWorker = reg.installing
          if (!newWorker) return

          newWorker.addEventListener("statechange", () => {
            if (newWorker.state === "installed" && navigator.serviceWorker.controller) {
              setUpdateRegistration(reg)
            }
          })
        })
      } catch {
        // Ignore service worker registration errors
      }
    }

    if (document.readyState === "complete") {
      registerSw()
    } else {
      window.addEventListener("load", registerSw, { once: true })
    }

    const handleControllerChange = () => {
      if (refreshingRef.current) return
      refreshingRef.current = true
      window.location.reload()
    }

    navigator.serviceWorker.addEventListener("controllerchange", handleControllerChange)
    return () => {
      navigator.serviceWorker.removeEventListener("controllerchange", handleControllerChange)
    }
  }, [])

  // 2. Check standalone status, iOS detection, and beforeinstallprompt / appinstalled
  useEffect(() => {
    if (typeof window === "undefined") return

    const checkStandalone = () => {
      const standaloneMatch = window.matchMedia("(display-mode: standalone)").matches
      const fullscreenMatch = window.matchMedia("(display-mode: fullscreen)").matches
      const minimalUiMatch = window.matchMedia("(display-mode: minimal-ui)").matches
      const iosStandalone = Boolean(window.navigator.standalone)
      return standaloneMatch || fullscreenMatch || minimalUiMatch || iosStandalone
    }

    const standalone = checkStandalone()
    setIsStandalone(standalone)

    const ua = window.navigator.userAgent || ""
    const isAppleMobile =
      /iPad|iPhone|iPod/.test(ua) ||
      (window.navigator.platform === "MacIntel" && window.navigator.maxTouchPoints > 1)
    setIsIOS(isAppleMobile)

    // Pick up any early captured beforeinstallprompt event
    if (window.__qcPosDeferredPrompt) {
      setDeferredPrompt(window.__qcPosDeferredPrompt)
    }

    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault()
      const promptEvent = e as BeforeInstallPromptEvent
      window.__qcPosDeferredPrompt = promptEvent
      setDeferredPrompt(promptEvent)
      setIsStandalone(checkStandalone())
    }

    const handleAppInstalled = () => {
      window.__qcPosDeferredPrompt = null
      setDeferredPrompt(null)
      setIsStandalone(true)
    }

    const mediaQuery = window.matchMedia("(display-mode: standalone)")
    const handleDisplayModeChange = (e: MediaQueryListEvent) => {
      if (e.matches) {
        setIsStandalone(true)
      }
    }

    window.addEventListener("beforeinstallprompt", handleBeforeInstallPrompt)
    window.addEventListener("appinstalled", handleAppInstalled)
    mediaQuery.addEventListener("change", handleDisplayModeChange)

    return () => {
      window.removeEventListener("beforeinstallprompt", handleBeforeInstallPrompt)
      window.removeEventListener("appinstalled", handleAppInstalled)
      mediaQuery.removeEventListener("change", handleDisplayModeChange)
    }
  }, [])

  const handleInstallClick = useCallback(async () => {
    const promptEvent = deferredPrompt || window.__qcPosDeferredPrompt
    if (!promptEvent) return

    setInstalling(true)
    try {
      await promptEvent.prompt()
      const choiceResult = await promptEvent.userChoice
      if (choiceResult.outcome === "accepted") {
        window.__qcPosDeferredPrompt = null
        setDeferredPrompt(null)
        setIsStandalone(true)
      }
    } catch {
      // Prompt could only be called once or failed
    } finally {
      setInstalling(false)
    }
  }, [deferredPrompt])

  const handleClose = useCallback(() => {
    // Hide for the current session (in-memory only so it appears again on next visit/open)
    setDismissedInSession(true)
  }, [])

  const handleUpdateRefresh = useCallback(() => {
    if (updateRegistration?.waiting) {
      updateRegistration.waiting.postMessage({ type: "SKIP_WAITING" })
    } else {
      window.location.reload()
    }
  }, [updateRegistration])

  const onAuthRoute =
    pathname === "/login" ||
    pathname === "/setup" ||
    pathname.startsWith("/forgot-password") ||
    pathname.startsWith("/reset-password") ||
    pathname.startsWith("/verify-email")

  const showInstallBanner =
    !onAuthRoute && !isStandalone && !dismissedInSession && !isInputFocused && (Boolean(deferredPrompt) || isIOS)

  // Show the install banner at most once per browser: persist as soon as it appears
  useEffect(() => {
    if (!showInstallBanner) return
    try {
      window.localStorage.setItem(INSTALL_SEEN_KEY, "1")
    } catch {
      // LocalStorage quota or privacy mode
    }
  }, [showInstallBanner])

  return (
    <>
      {/* Update Available Toast */}
      {updateRegistration && (
        <div
          role="status"
          aria-live="polite"
          className="fixed top-4 right-4 z-[10000] flex items-center gap-3 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white/95 dark:bg-zinc-900/95 backdrop-blur-md px-4 py-3 text-zinc-900 dark:text-zinc-100 shadow-2xl animate-[pwaSlideUp_0.3s_cubic-bezier(0.16,1,0.3,1)]"
        >
          <button
            type="button"
            onClick={handleUpdateRefresh}
            className="flex items-center gap-2.5 text-left text-sm font-medium min-h-[44px] px-1 cursor-pointer"
          >
            <RefreshCw className="h-4 w-4 text-blue-600 dark:text-blue-400 shrink-0 animate-spin" />
            <span>New version available, tap to refresh</span>
          </button>
          <button
            type="button"
            onClick={() => setUpdateRegistration(null)}
            aria-label="Dismiss update notification"
            className="flex h-11 w-11 items-center justify-center rounded-lg text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Custom Bottom-Left Install Banner */}
      {showInstallBanner && (
        <aside
          aria-label="Install QC POS App"
          className="pwa-install-banner fixed left-4 bottom-4 md:bottom-6 z-[9999] w-[calc(100vw-32px)] max-w-[360px] rounded-2xl border border-zinc-200/90 dark:border-zinc-800/90 bg-white/95 dark:bg-zinc-900/95 backdrop-blur-md p-4 text-zinc-900 dark:text-zinc-100 shadow-[0_12px_40px_rgba(0,0,0,0.22)] dark:shadow-[0_12px_40px_rgba(0,0,0,0.6)] transition-all duration-300"
        >
          <div className="flex items-start gap-3.5">
            {/* App Icon */}
            <img
              src="/icons/icon-192x192.png"
              alt="QC POS"
              width={48}
              height={48}
              className="h-12 w-12 shrink-0 rounded-xl shadow-sm select-none"
            />

            {/* Text Content */}
            <div className="flex-1 min-w-0 pr-1">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-bold tracking-tight text-zinc-900 dark:text-zinc-50 truncate">
                  Install QC POS
                </h3>
              </div>
              <p className="mt-0.5 text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed">
                Get faster access and work offline
              </p>

              {isIOS && !deferredPrompt && (
                <div className="mt-2.5 flex items-center gap-1.5 rounded-lg bg-zinc-100 dark:bg-zinc-800/90 px-2.5 py-2 text-[11px] font-medium text-zinc-700 dark:text-zinc-300">
                  <Share className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
                  <span>Tap Share, then Add to Home Screen</span>
                </div>
              )}

              {deferredPrompt && (
                <div className="mt-3 flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleInstallClick}
                    disabled={installing}
                    className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#287cff] to-[#7c3cff] px-4 py-2 text-xs font-semibold text-white shadow-sm hover:opacity-95 active:scale-[0.98] transition-all cursor-pointer disabled:opacity-60"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>{installing ? "Installing..." : "Install"}</span>
                  </button>
                </div>
              )}
            </div>

            {/* Close (X) Button - min 44x44px tap target */}
            <button
              type="button"
              onClick={handleClose}
              aria-label="Close install banner"
              className="-mr-1 -mt-1 flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700 dark:hover:bg-zinc-800 dark:hover:text-zinc-200 transition-colors cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </aside>
      )}
    </>
  )
}
