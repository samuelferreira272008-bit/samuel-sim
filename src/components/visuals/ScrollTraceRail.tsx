import { useEffect, useState } from "react";
import { cn } from "@/lib/utils";

export interface TraceStop {
  id: string;
  label: string;
}

interface ScrollTraceRailProps {
  stops: TraceStop[];
}

/**
 * Scroll-as-playhead trace rail (scroll-craft signature move).
 * Tracks overall scroll progress along the Home narrative chapters and allows jumping cleanly.
 */
export function ScrollTraceRail({ stops }: ScrollTraceRailProps) {
  const [progress, setProgress] = useState(0);
  const [activeId, setActiveId] = useState(stops[0]?.id ?? "");

  useEffect(() => {
    if (typeof window === "undefined") return;
    let raf = 0;

    const update = () => {
      raf = 0;
      const doc = document.documentElement;
      const scrollTop = window.scrollY || doc.scrollTop;
      const maxScroll = Math.max(doc.scrollHeight - window.innerHeight, 1);
      setProgress(Math.min(1, Math.max(0, scrollTop / maxScroll)));

      const markerY = window.innerHeight * 0.35;
      let current = stops[0]?.id ?? "";
      for (const stop of stops) {
        const el = document.getElementById(stop.id);
        if (!el) continue;
        const rect = el.getBoundingClientRect();
        if (rect.top <= markerY) {
          current = stop.id;
        }
      }
      setActiveId(current);
    };

    const onScroll = () => {
      if (!raf) raf = window.requestAnimationFrame(update);
    };

    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll, { passive: true });

    return () => {
      if (raf) window.cancelAnimationFrame(raf);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
  }, [stops]);

  const jumpTo = (id: string) => {
    const el = document.getElementById(id);
    if (!el) return;
    const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;
    el.scrollIntoView({ behavior: reduced ? "auto" : "smooth", block: "start" });
  };

  return (
    <>
      {/* Top 2px precision playhead line */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-x-0 top-16 z-40 h-[2px] bg-border/30"
      >
        <div
          className="h-full origin-left bg-foreground transition-none will-change-transform"
          style={{ transform: `scaleX(${progress.toFixed(4)})` }}
        />
      </div>

      {/* Desktop interactive chapter trace dock */}
      <nav
        aria-label="Navegação de secções"
        className="fixed bottom-5 left-1/2 z-40 hidden -translate-x-1/2 items-center gap-1 rounded-2xl border border-border/80 bg-background/90 px-2 py-1.5 shadow-elegant backdrop-blur-xl md:inline-flex"
      >
        {stops.map((stop, index) => {
          const isActive = stop.id === activeId;
          return (
            <button
              key={stop.id}
              type="button"
              onClick={() => jumpTo(stop.id)}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-medium transition-[color,background-color] duration-150 ease-out-emil focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                isActive
                  ? "bg-foreground text-background font-semibold"
                  : "text-muted-foreground hover:text-foreground hover:bg-secondary/70",
              )}
            >
              <span className="font-mono text-[10px] opacity-70 tabular-nums">
                {String(index + 1).padStart(2, "0")}
              </span>
              <span>{stop.label}</span>
            </button>
          );
        })}
      </nav>
    </>
  );
}
