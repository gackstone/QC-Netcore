"use client"

import * as React from "react"
import { Clock } from "lucide-react"

export function LiveClock() {
  const [mounted, setMounted] = React.useState(false)
  const [timeStr, setTimeStr] = React.useState("")
  const [dateStr, setDateStr] = React.useState("")

  React.useEffect(() => {
    setMounted(true)

    const updateDateTime = () => {
      const now = new Date()
      // e.g. "03:43:51 PM"
      setTimeStr(
        now.toLocaleTimeString(undefined, {
          hour: "2-digit",
          minute: "2-digit",
          second: "2-digit",
          hour12: true,
        })
      )
      // e.g. "Saturday, October 31, 2026"
      setDateStr(
        now.toLocaleDateString(undefined, {
          weekday: "long",
          year: "numeric",
          month: "long",
          day: "numeric",
        })
      )
    }

    updateDateTime()
    const timer = setInterval(updateDateTime, 1000)
    return () => clearInterval(timer)
  }, [])

  if (!mounted) {
    return (
      <div className="flex flex-col gap-1 min-h-[44px] justify-center" aria-hidden="true">
        <div className="flex items-center gap-1.5 text-primary">
          <Clock className="h-4 w-4 shrink-0 opacity-40 animate-pulse" />
          <span className="font-mono text-sm font-bold tracking-tight opacity-40">--:--:-- --</span>
        </div>
        <div className="h-3 w-32 bg-muted/40 rounded animate-pulse" />
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-0.5" aria-label={`Current time: ${timeStr}, ${dateStr}`}>
      <div className="flex items-center gap-1.5 text-primary">
        <Clock className="h-4 w-4 shrink-0" />
        <span className="font-mono text-sm font-bold tracking-tight">{timeStr}</span>
      </div>
      <p className="text-xs text-muted-foreground font-medium tracking-tight truncate">{dateStr}</p>
    </div>
  )
}
