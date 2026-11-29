import React from "react";
import { cn } from "@/lib/utils";

/**
 * Crisp static SVG Sparkle Icon without decorative infinite spin/pulse
 */
export function LottieSpark({ className }: { className?: string }) {
  return (
    <span
      className={cn("inline-flex items-center justify-center shrink-0", className)}
      aria-hidden="true"
    >
      <svg viewBox="0 0 24 24" fill="none" className="h-full w-full">
        <path
          d="M12 2L14.2 9.8L22 12L14.2 14.2L12 22L9.8 14.2L2 12L9.8 9.8L12 2Z"
          fill="currentColor"
        />
      </svg>
    </span>
  );
}

/**
 * Crisp Play Icon for Sandbox & App Run without decorative animate-ping
 */
export function LottiePlayPulse({ className }: { className?: string }) {
  return (
    <span
      className={cn("relative inline-flex items-center justify-center shrink-0", className)}
      aria-hidden="true"
    >
      <svg viewBox="0 0 24 24" fill="currentColor" className="h-[80%] w-[80%]">
        <path d="M8 5.5v13l10-6.5-10-6.5z" />
      </svg>
    </span>
  );
}

/**
 * Subtle chip helper for interactive controls only
 */
export function TactileBadge({
  children,
  className,
  active = false,
}: {
  children: React.ReactNode;
  className?: string;
  active?: boolean;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-lg border border-border/80 bg-background px-2.5 py-1 text-xs font-medium text-foreground transition-[border-color,background-color,transform] duration-150 ease-out-emil active:scale-[0.97] hover:border-foreground/40",
        active && "border-foreground/60 bg-foreground/5",
        className,
      )}
    >
      {children}
    </span>
  );
}

/**
 * Clean Empty State Icon without infinite spin/pulse
 */
export function LottieEmptyStateVisual({ className }: { className?: string }) {
  return (
    <span
      className={cn("relative inline-flex items-center justify-center shrink-0", className)}
      aria-hidden="true"
    >
      <svg viewBox="0 0 80 80" fill="none" className="h-full w-full">
        <circle
          cx="40"
          cy="40"
          r="28"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeDasharray="5 5"
          className="opacity-35"
        />
        <circle
          cx="40"
          cy="40"
          r="15"
          stroke="currentColor"
          strokeWidth="2"
          className="opacity-75"
        />
      </svg>
    </span>
  );
}
