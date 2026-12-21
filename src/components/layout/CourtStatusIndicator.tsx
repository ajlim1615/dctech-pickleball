import { cn } from "@/lib/utils";
import type { CourtStatus } from "@/types/database.types";

interface CourtStatusIndicatorProps {
  status: CourtStatus;
  className?: string;
}

export function CourtStatusIndicator({ status, className }: CourtStatusIndicatorProps) {
  const configs: Record<
    CourtStatus,
    { label: string; dotClass: string; textClass: string; bgClass: string }
  > = {
    available: {
      label: "AVAILABLE",
      dotClass: "bg-slate-400 dark:bg-slate-500",
      textClass: "text-slate-700 dark:text-slate-300 font-semibold",
      bgClass: "border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-800",
    },
    occupied: {
      label: "IN PLAY",
      dotClass: "bg-emerald-500 dark:bg-emerald-400 animate-pulse",
      textClass: "text-emerald-700 dark:text-emerald-400 font-semibold",
      bgClass: "border-emerald-500/30 bg-emerald-50 dark:bg-emerald-950/40",
    },
    maintenance: {
      label: "MAINTENANCE",
      dotClass: "bg-rose-500 dark:bg-rose-400",
      textClass: "text-rose-700 dark:text-rose-400 font-semibold",
      bgClass: "border-rose-500/30 bg-rose-50 dark:bg-rose-950/40",
    },
    reserved: {
      label: "RESERVED",
      dotClass: "bg-amber-500 dark:bg-amber-400",
      textClass: "text-amber-700 dark:text-amber-400 font-semibold",
      bgClass: "border-amber-500/30 bg-amber-50 dark:bg-amber-950/40",
    },
  };

  const config = configs[status] || configs.available;

  return (
    <div
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-mono font-medium",
        config.bgClass,
        config.textClass,
        className
      )}
    >
      <span className={cn("h-1.5 w-1.5 rounded-full", config.dotClass)} />
      <span>{config.label}</span>
    </div>
  );
}
