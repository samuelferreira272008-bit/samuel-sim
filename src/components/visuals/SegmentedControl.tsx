import React from "react";
import { cn } from "@/lib/utils";

export interface SegmentOption<T extends string = string> {
  value: T;
  label: string;
  count?: number;
  icon?: React.ReactNode;
}

interface SegmentedControlProps<T extends string = string> {
  options: SegmentOption<T>[];
  value: T;
  onChange: (val: T) => void;
  className?: string;
  name?: string;
}

export function SegmentedControl<T extends string = string>({
  options,
  value,
  onChange,
  className,
}: SegmentedControlProps<T>) {
  return (
    <div
      role="tablist"
      className={cn(
        "inline-flex items-center gap-1 rounded-xl border border-border/80 bg-secondary/60 p-1 max-w-full overflow-x-auto no-scrollbar",
        className,
      )}
    >
      {options.map((opt) => {
        const isActive = value === opt.value;
        return (
          <button
            key={opt.value}
            role="tab"
            aria-selected={isActive}
            type="button"
            onClick={() => onChange(opt.value)}
            className={cn(
              "relative flex min-h-[44px] sm:min-h-[36px] items-center justify-center gap-1.5 rounded-lg px-3.5 py-2 sm:py-1.5 text-xs sm:text-sm font-medium transition-[color,background-color,box-shadow,transform] duration-150 ease-out-emil outline-none select-none active:scale-[0.97] focus-visible:ring-2 focus-visible:ring-ring",
              isActive
                ? "bg-background text-foreground font-semibold shadow-xs border border-border/70"
                : "border border-transparent text-muted-foreground hover:text-foreground",
            )}
          >
            {opt.icon && <span className="shrink-0">{opt.icon}</span>}
            <span className="whitespace-nowrap">{opt.label}</span>
            {typeof opt.count === "number" && (
              <span
                className={cn(
                  "text-[11px] font-medium tabular-nums",
                  isActive ? "text-foreground/80" : "text-muted-foreground",
                )}
              >
                ({opt.count})
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
