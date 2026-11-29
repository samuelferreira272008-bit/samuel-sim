import { useEffect, useRef, useState, type ReactNode, type MouseEvent } from "react";
import { motion, useMotionValue, useSpring, useTransform } from "framer-motion";
import { cn } from "@/lib/utils";

interface GlowCardProps {
  children: ReactNode;
  className?: string;
  enableTilt?: boolean;
}

/**
 * Interactive Card with pointer-fine 3D tilt, specular highlight, and crisp press feedback.
 * Hover lift & tilt are gated to (hover: hover) and (pointer: fine) devices.
 */
export function GlowCard({ children, className, enableTilt = true }: GlowCardProps) {
  const cardRef = useRef<HTMLDivElement>(null);
  const [isHovered, setIsHovered] = useState(false);
  const [canHover, setCanHover] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined" || !window.matchMedia) return;
    const mq = window.matchMedia("(hover: hover) and (pointer: fine)");
    setCanHover(mq.matches);
    const handler = (e: MediaQueryListEvent) => setCanHover(e.matches);
    mq.addEventListener?.("change", handler);
    return () => mq.removeEventListener?.("change", handler);
  }, []);

  const tiltActive = enableTilt && canHover;

  const mouseX = useMotionValue(0);
  const mouseY = useMotionValue(0);

  const springConfig = { stiffness: 360, damping: 28, mass: 0.5 };
  const rotateX = useSpring(useTransform(mouseY, [-0.5, 0.5], [5, -5]), springConfig);
  const rotateY = useSpring(useTransform(mouseX, [-0.5, 0.5], [-5, 5]), springConfig);

  const handleMouseMove = (e: MouseEvent<HTMLDivElement>) => {
    if (!canHover) return;
    const el = cardRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;

    el.style.setProperty("--mx", `${x}px`);
    el.style.setProperty("--my", `${y}px`);

    if (tiltActive) {
      mouseX.set(x / rect.width - 0.5);
      mouseY.set(y / rect.height - 0.5);
    }
  };

  const handleMouseEnter = () => {
    if (canHover) setIsHovered(true);
  };

  const handleMouseLeave = () => {
    setIsHovered(false);
    if (tiltActive) {
      mouseX.set(0);
      mouseY.set(0);
    }
  };

  return (
    <motion.div
      ref={cardRef}
      onMouseMove={handleMouseMove}
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
      style={{
        rotateX: tiltActive ? rotateX : 0,
        rotateY: tiltActive ? rotateY : 0,
        transformStyle: tiltActive ? "preserve-3d" : undefined,
      }}
      whileHover={canHover ? { y: -2 } : undefined}
      whileTap={{ scale: 0.985 }}
      transition={{ duration: 0.18, ease: [0.23, 1, 0.32, 1] }}
      className={cn(
        "group relative overflow-hidden rounded-2xl border border-border/80 bg-card shadow-xs transition-[border-color,box-shadow] duration-200 ease-out-emil hover:border-foreground/30 hover:shadow-elegant",
        className,
      )}
    >
      {canHover && (
        <div
          className="pointer-events-none absolute inset-0 opacity-0 transition-opacity duration-200 group-hover:opacity-100"
          style={{
            background:
              "radial-gradient(420px circle at var(--mx, 50%) var(--my, 50%), rgba(255, 255, 255, 0.06), transparent 50%)",
          }}
        />
      )}

      <div
        className="relative"
        style={
          tiltActive
            ? {
                transform: isHovered ? "translateZ(8px)" : "translateZ(0px)",
                transition: "transform 180ms cubic-bezier(0.23, 1, 0.32, 1)",
              }
            : undefined
        }
      >
        {children}
      </div>
    </motion.div>
  );
}
