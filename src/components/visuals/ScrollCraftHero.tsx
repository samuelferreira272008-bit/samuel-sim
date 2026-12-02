import { useEffect, useRef } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, Globe, Mail, MapPin, MessageCircle, Play } from "lucide-react";
import { Button } from "@/components/ui/button";
import { HeroBubblesBackground } from "@/components/visuals/HeroScene";
import portraitFallback from "@/assets/hero-portrait.jpg";

interface SpotlightItem {
  id: string;
  title: string;
  subtitle: string;
  href: string;
  kind: string;
}

interface ScrollCraftHeroProps {
  fullName: string;
  headline: string;
  bioSummary: string;
  location: string;
  contactEmail?: string | null;
  waLink?: string | null;
  socialEntries: [string, string][];
  socialLabels: Record<string, string>;
  portraitUrl?: string | null;
  spotlight?: SpotlightItem | null;
  metrics: {
    itemsCount: number;
    postsCount: number;
    productsCount: number;
    businessesCount: number;
  };
}

/**
 * Dimensional Multi-Plane Hero (scroll-craft hero-depth + emil-design speed).
 * Separates interactive background canvas, midground portrait frame, and foreground
 * overlapping spotlight card via subtle rAF-updated `--hero-p` scroll depth.
 * Essential headline and CTAs sit at 1x speed and full opacity from first paint.
 */
export function ScrollCraftHero({
  fullName,
  headline,
  bioSummary,
  location,
  contactEmail,
  waLink,
  socialEntries,
  socialLabels,
  portraitUrl,
  spotlight,
  metrics,
}: ScrollCraftHeroProps) {
  const sectionRef = useRef<HTMLElement>(null);

  useEffect(() => {
    const el = sectionRef.current;
    if (!el || typeof window === "undefined") return;
    const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;
    if (reduced) {
      el.style.setProperty("--hero-p", "0");
      return;
    }

    let raf = 0;
    const update = () => {
      raf = 0;
      const rect = el.getBoundingClientRect();
      const total = Math.max(rect.height, 1);
      const p = Math.min(1, Math.max(0, -rect.top / total));
      el.style.setProperty("--hero-p", p.toFixed(4));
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
  }, []);

  const resolvedPortrait = portraitUrl?.trim() || portraitFallback;

  return (
    <section
      id="visao"
      ref={sectionRef}
      className="relative overflow-hidden bg-background"
    >
      {/* Plane 1: Interactive Monochrome Dot-Matrix & Glass Canvas + Atmospheric Grain */}
      <HeroBubblesBackground />
      <div aria-hidden="true" className="sc-grain pointer-events-none absolute inset-0 z-[1]" />

      <div className="relative z-10 mx-auto max-w-7xl px-4 pt-8 pb-10 sm:px-6 sm:pt-16 sm:pb-16 lg:px-8 lg:pt-20 lg:pb-20">
        <div className="grid items-center gap-8 sm:gap-10 lg:grid-cols-[1.2fr_0.8fr] lg:gap-14">
          {/* Editorial 1x Copy Column — Instant legibility, zero blocking fade */}
          <div className="min-w-0">
            <p className="font-mono text-xs font-medium tracking-[0.14em] text-muted-foreground">
              {headline}
            </p>

            <h1 className="mt-3 sm:mt-4 font-display text-4xl font-extrabold tracking-[-0.035em] text-foreground sm:text-6xl lg:text-[4.5rem] lg:leading-[0.98] break-words">
              {fullName}
            </h1>

            <p className="mt-4 sm:mt-5 max-w-[58ch] text-base leading-relaxed text-muted-foreground sm:text-lg">
              {bioSummary}
            </p>

            {/* Clean inline metadata strip */}
            <div className="mt-5 sm:mt-6 flex flex-wrap items-center gap-x-2.5 sm:gap-x-3 gap-y-1 text-xs sm:text-sm text-muted-foreground">
              <span className="inline-flex items-center gap-1.5 font-medium text-foreground">
                <MapPin className="h-3.5 w-3.5 shrink-0" />
                {location}
              </span>
              {contactEmail && (
                <>
                  <span aria-hidden="true" className="text-border">·</span>
                  <a
                    href={`mailto:${contactEmail}`}
                    className="inline-flex min-h-[44px] sm:min-h-0 max-w-full items-center gap-1.5 transition-colors duration-150 hover:text-foreground"
                  >
                    <Mail className="h-3.5 w-3.5 shrink-0" />
                    <span className="min-w-0 [overflow-wrap:anywhere]">{contactEmail}</span>
                  </a>
                </>
              )}
              {socialEntries.slice(0, 4).map(([key, url]) => (
                <span key={key} className="inline-flex items-center gap-3">
                  <span aria-hidden="true" className="text-border">·</span>
                  <a
                    href={url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-[44px] sm:min-h-0 items-center gap-1.5 transition-colors duration-150 hover:text-foreground"
                  >
                    <Globe className="h-3.5 w-3.5 shrink-0" />
                    <span>{socialLabels[key] ?? key}</span>
                  </a>
                </span>
              ))}
            </div>

            {/* Action Hierarchy: 1 Primary CTA + 1 Calm Secondary + 1 Direct Contact */}
            <div className="mt-8 flex flex-col sm:flex-row w-full sm:w-auto items-stretch sm:items-center gap-3">
              <Button
                asChild
                size="lg"
                className="w-full sm:w-auto min-h-[46px] rounded-xl font-semibold shadow-glow active:scale-[0.97]"
              >
                <Link to="/apps">
                  Explorar Apps <ArrowRight className="ml-2 h-4 w-4" />
                </Link>
              </Button>
              <Button
                asChild
                variant="outline"
                size="lg"
                className="glass w-full sm:w-auto min-h-[46px] rounded-xl font-medium active:scale-[0.97]"
              >
                <Link to="/projetos">Ver Projetos</Link>
              </Button>
              {waLink ? (
                <Button
                  asChild
                  variant="ghost"
                  size="lg"
                  className="w-full sm:w-auto min-h-[46px] rounded-xl font-medium text-muted-foreground hover:text-foreground"
                >
                  <a href={waLink} target="_blank" rel="noopener noreferrer">
                    <MessageCircle className="mr-2 h-4 w-4" /> WhatsApp
                  </a>
                </Button>
              ) : (
                <Button
                  asChild
                  variant="ghost"
                  size="lg"
                  className="w-full sm:w-auto min-h-[46px] rounded-xl font-medium text-muted-foreground hover:text-foreground"
                >
                  <Link to="/contacto">
                    <Mail className="mr-2 h-4 w-4" /> Contacto
                  </Link>
                </Button>
              )}
            </div>
          </div>

          {/* Plane 2 & 3: Layered Portrait Midground + Overlapping Foreground Live Card */}
          <div className="relative mx-auto w-full max-w-[320px] sm:max-w-[380px] lg:max-w-none min-w-0">
            {/* Plane 2: Architectural Portrait Plate */}
            <div
              className="relative overflow-hidden rounded-3xl border border-border/80 bg-card p-2 edge-light will-change-transform"
              style={{
                transform: "translate3d(0, calc(var(--hero-p, 0) * -28px), 0)",
              }}
            >
              <div className="relative aspect-[4/4.4] sm:aspect-[4/4.8] w-full overflow-hidden rounded-2xl bg-secondary">
                <img
                  src={resolvedPortrait}
                  alt={fullName}
                  decoding="async"
                  {...({ fetchpriority: "high" } as Record<string, string>)}
                  className="h-full w-full object-cover object-top"
                />
                {/* Corner scrim only at bottom-left behind overlapping card contrast if needed */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-x-0 bottom-0 h-28 bg-gradient-to-t from-background/70 via-background/20 to-transparent"
                />
              </div>
            </div>

            {/* Plane 3: Foreground Overlapping Spotlight Card (True overlap depth crossing frame boundary) */}
            {spotlight && (
              <Link
                to={spotlight.href}
                className="group relative -mt-8 mx-2 sm:mx-0 sm:mt-0 sm:absolute sm:-bottom-5 sm:-left-6 sm:right-8 z-20 block rounded-2xl border border-border/90 bg-background/95 p-3.5 sm:p-4 edge-light backdrop-blur-xl transition-[border-color,box-shadow] duration-150 ease-out-emil hover:border-foreground/40 will-change-transform"
                style={{
                  transform: "translate3d(0, calc(var(--hero-p, 0) * 16px), 0)",
                }}
              >
                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-mono text-[11px] font-medium text-muted-foreground">
                      {spotlight.kind}
                    </p>
                    <p className="mt-0.5 truncate font-display text-sm sm:text-base font-bold text-foreground">
                      {spotlight.title}
                    </p>
                    <p className="mt-0.5 truncate text-xs text-muted-foreground">
                      {spotlight.subtitle}
                    </p>
                  </div>
                  <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-foreground text-background transition-transform duration-150 ease-out-emil group-hover:scale-105">
                    <Play className="h-3.5 w-3.5 fill-current" />
                  </span>
                </div>
              </Link>
            )}
          </div>
        </div>
      </div>

      {/* Real Grounded Metrics Ribbon (tabular-nums) */}
      <div className="relative z-10 border-y border-border/60 bg-card/70 backdrop-blur-xl">
        <div className="mx-auto max-w-7xl px-4 py-5 sm:px-6 lg:px-8">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 sm:gap-6">
            <Link
              to="/apps"
              className="group flex min-h-[60px] flex-col justify-center rounded-xl px-3 py-2 transition-colors duration-150 hover:bg-secondary/70"
            >
              <span className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-foreground tabular-nums">
                {metrics.itemsCount}
              </span>
              <span className="text-xs text-muted-foreground mt-0.5 group-hover:text-foreground transition-colors">
                Apps, Projetos & Lab
              </span>
            </Link>
            <Link
              to="/blog"
              className="group flex min-h-[60px] flex-col justify-center rounded-xl px-3 py-2 transition-colors duration-150 hover:bg-secondary/70"
            >
              <span className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-foreground tabular-nums">
                {metrics.postsCount}
              </span>
              <span className="text-xs text-muted-foreground mt-0.5 group-hover:text-foreground transition-colors">
                Artigos Publicados
              </span>
            </Link>
            <Link
              to="/produtos"
              className="group flex min-h-[60px] flex-col justify-center rounded-xl px-3 py-2 transition-colors duration-150 hover:bg-secondary/70"
            >
              <span className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-foreground tabular-nums">
                {metrics.productsCount}
              </span>
              <span className="text-xs text-muted-foreground mt-0.5 group-hover:text-foreground transition-colors">
                Produtos & Soluções
              </span>
            </Link>
            <Link
              to="/empresas"
              className="group flex min-h-[60px] flex-col justify-center rounded-xl px-3 py-2 transition-colors duration-150 hover:bg-secondary/70"
            >
              <span className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-foreground tabular-nums">
                {metrics.businessesCount > 0 ? metrics.businessesCount : 9}
              </span>
              <span className="text-xs text-muted-foreground mt-0.5 group-hover:text-foreground transition-colors">
                {metrics.businessesCount > 0 ? "Marcas & Negócios" : "Áreas Integradas"}
              </span>
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}
