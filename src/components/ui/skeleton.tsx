import { cn } from "@/lib/utils"

function Skeleton({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="skeleton"
      className={cn(
        "relative overflow-hidden rounded-lg bg-slate-200/80 dark:bg-slate-800/75 pp-shimmer",
        className
      )}
      {...props}
    />
  )
}

export { Skeleton }
