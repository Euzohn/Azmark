import { cn } from "@/lib/utils";

interface StatProps {
  label: string;
  value: string | number;
  hint?: string;
  className?: string;
}

/**
 * Compact metric block: a tabular-figures value over a muted label.
 * Used in the dashboard hero strip and statistics, replacing the old
 * equal-height tile walls.
 */
export function Stat({ label, value, hint, className }: StatProps) {
  return (
    <div className={cn("flex flex-col gap-1", className)}>
      <div className="font-display text-3xl font-medium leading-none tracking-[-0.035em] tabular-nums text-foreground md:text-4xl">
        {value}
      </div>
      <div className="mt-1 text-xs font-medium tracking-wide text-muted-foreground">{label}</div>
      {hint ? <div className="text-[11px] text-muted-foreground">{hint}</div> : null}
    </div>
  );
}
