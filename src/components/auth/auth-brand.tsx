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
      <img
        src="/logo.png"
        alt=""
        width={28}
        height={28}
        className="h-7 w-7 object-contain"
      />
      <span className="text-[17px] font-bold tracking-tight text-foreground">
        Quantum POS
      </span>
    </Link>
  )
}
