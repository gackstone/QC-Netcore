import Link from "next/link"
import { cn } from "@/lib/utils"

export function AuthBrand({ className }: { className?: string }) {
  return (
    <Link
      href="/"
      className={cn(
        "group inline-flex items-center gap-2.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 rounded-lg",
        className
      )}
    >
      <span className="grid h-9 w-9 place-items-center rounded-[10px] bg-[#0f172a] ring-1 ring-black/10 dark:ring-white/15">
        <img src="/logo.png" alt="" width={22} height={22} className="h-[22px] w-[22px] object-contain" />
      </span>
      <span className="text-[17px] font-bold tracking-tight text-foreground">
        Quantum POS
      </span>
    </Link>
  )
}
