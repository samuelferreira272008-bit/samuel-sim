import { useState } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { FolderOpen, Download, Play, AppWindow } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState } from "@/components/dashboard/EmptyState";
import { AppRunnerModal } from "@/components/repo/AppRunner";
import { GlowCard } from "@/components/visuals/GlowCard";
import { LottiePlayPulse } from "@/components/visuals/LottieMicro";
import { useSEO } from "@/lib/seo";
import { db, formatPrice, normalizeExternalUrl, repoTypePath } from "@/lib/repo";

interface RepoItemRow {
  id: string;
  title: string;
  description?: string | null;
  thumbnail_url?: string | null;
  gallery?: string[] | null;
  transparent_thumbnail?: boolean | null;
  content_url?: string | null;
  download_url?: string | null;
  version?: string | null;
  price?: number | null;
  status?: string | null;
}

const config: Record<string, { title: string; subtitle: string; eyebrow: string }> = {
  app: {
    title: "Apps & Programas",
    subtitle: "Softwares, aplicações e programas prontos para executar no navegador ou descarregar.",
    eyebrow: "Repositório de Software",
  },
  project: {
    title: "Projetos",
    subtitle: "Trabalhos, produtos digitais e experiências que construí em público.",
    eyebrow: "Portfólio & Engenharia",
  },
  content: {
    title: "Conteúdos",
    subtitle: "Artigos, tutoriais técnicos, guias, vídeos e materiais educativos.",
    eyebrow: "Publicações",
  },
};

export default function Repositorio({ type }: { type: "app" | "project" | "content" }) {
  const c = config[type];
  useSEO({ title: `${c.title} — Samuel Simão`, description: c.subtitle });
  const [q, setQ] = useState("");
  const [runningApp, setRunningApp] = useState<{ title: string; url: string } | null>(null);

  const { data: rawItems = [], isLoading } = useQuery({
    queryKey: ["repo", type],
    queryFn: async () =>
      (
        await db
          .from("content_items")
          .select("*")
          .eq("type", type)
          .neq("status", "archived")
          .order("created_at", { ascending: false })
      ).data ?? [],
  });

  // Deduplicate entries by normalized title (e.g., OpenCut published vs duplicate Opencut beta)
  const items = Array.from(
    (rawItems as Array<Record<string, unknown>>).reduce((map, current) => {
      const key = String(current.title ?? "").trim().toLowerCase();
      if (!key) return map;
      const existing = map.get(key);
      if (!existing) {
        map.set(key, current);
      } else {
        const existingScore =
          (existing.status === "published" ? 2 : 0) + (existing.content_url ? 1 : 0);
        const currentScore =
          (current.status === "published" ? 2 : 0) + (current.content_url ? 1 : 0);
        if (currentScore > existingScore) {
          map.set(key, current);
        }
      }
      return map;
    }, new Map<string, Record<string, unknown>>()).values(),
  );

  const shown = (items as unknown as RepoItemRow[]).filter((i) =>
    `${i.title} ${i.description ?? ""}`.toLowerCase().includes(q.toLowerCase()),
  );

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:py-16 sm:px-6 lg:px-8">
      <h1 className="font-display text-3xl font-extrabold tracking-tight text-foreground sm:text-5xl">
        {c.title}
      </h1>
      <p className="mt-2.5 max-w-[60ch] text-base sm:text-lg text-muted-foreground">{c.subtitle}</p>

      <div className="mb-6 sm:mb-8 mt-6 sm:mt-8 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 sm:gap-4">
        <Input
          className="w-full sm:max-w-sm h-11 sm:h-10 rounded-xl"
          placeholder="Pesquisar..."
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
        {type === "app" && (
          <span className="text-xs text-muted-foreground flex items-center gap-1.5">
            <AppWindow className="h-3.5 w-3.5 text-foreground shrink-0" />
            <span>Aplicações com execução direta em sandbox</span>
          </span>
        )}
      </div>

      {isLoading ? (
        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-72 rounded-2xl" />
          ))}
        </div>
      ) : shown.length === 0 ? (
        <EmptyState
          icon={FolderOpen}
          title="Nada por aqui ainda"
          description="Brevemente novas publicações neste repositório."
        />
      ) : (
        <div className="grid gap-4 sm:gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {shown.map((it) => {
            const img = it.thumbnail_url ?? it.gallery?.[0];
            const resolvedUrl = normalizeExternalUrl(it.content_url);
            const hasWebUrl = !!resolvedUrl;

            return (
              <GlowCard
                key={it.id}
                enableTilt={true}
                className="flex flex-col justify-between"
              >
                <Link to={`${repoTypePath[type]}/${it.id}`} className="block">
                  <div className="aspect-video overflow-hidden bg-muted relative">
                    {img ? (
                      <img
                        src={img}
                        alt={it.title}
                        loading="lazy"
                        decoding="async"
                        className={`h-full w-full hover-zoom ${
                          it.transparent_thumbnail ? "object-contain p-6" : "object-cover"
                        }`}
                      />
                    ) : (
                      <div className="flex h-full items-center justify-center">
                        <FolderOpen className="h-10 w-10 text-muted-foreground/60" />
                      </div>
                    )}
                  </div>

                  <div className="space-y-2 p-4 sm:p-5">
                    {(type === "app" || it.version || it.download_url || hasWebUrl) && (
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs font-medium text-muted-foreground tabular-nums">
                        {type === "app" && (
                          <span className="font-semibold text-foreground">{formatPrice(it.price)}</span>
                        )}
                        {it.version && (
                          <span>
                            {type === "app" && <span aria-hidden="true" className="text-border mr-2">·</span>}
                            v{it.version}
                          </span>
                        )}
                        {it.download_url && (
                          <span className="inline-flex items-center gap-1">
                            {(type === "app" || it.version) && <span aria-hidden="true" className="text-border mr-1">·</span>}
                            <Download className="h-3 w-3" /> Download
                          </span>
                        )}
                        {hasWebUrl && (
                          <span className="inline-flex items-center gap-1 text-foreground">
                            {(type === "app" || it.version || it.download_url) && <span aria-hidden="true" className="text-border mr-1">·</span>}
                            <LottiePlayPulse className="h-3 w-3" /> Executável
                          </span>
                        )}
                      </div>
                    )}
                    <h3 className="text-base sm:text-lg font-bold text-foreground group-hover:text-foreground/90 transition-colors duration-150">
                      {it.title}
                    </h3>
                    {it.description && (
                      <p className="line-clamp-2 text-xs sm:text-sm text-muted-foreground leading-relaxed">
                        {it.description}
                      </p>
                    )}
                  </div>
                </Link>

                {/* Bottom Actions Bar */}
                <div className="flex items-center justify-between border-t border-border/60 p-3 sm:p-4 bg-secondary/20 gap-2">
                  <Button variant="ghost" size="sm" asChild className="text-xs min-h-[44px] sm:min-h-[38px] px-3">
                    <Link to={`${repoTypePath[type]}/${it.id}`}>Ver Detalhes</Link>
                  </Button>

                  {hasWebUrl && resolvedUrl && (
                    <Button
                      size="sm"
                      onClick={() => setRunningApp({ title: it.title, url: resolvedUrl })}
                      className="text-xs font-semibold shadow-xs min-h-[44px] sm:min-h-[38px] px-3.5"
                    >
                      <Play className="mr-1.5 h-3.5 w-3.5 fill-current" /> Executar App
                    </Button>
                  )}
                </div>
              </GlowCard>
            );
          })}
        </div>
      )}

      {/* Instant Runner Modal */}
      <AppRunnerModal
        open={!!runningApp}
        onOpenChange={(open) => !open && setRunningApp(null)}
        title={runningApp?.title ?? ""}
        url={runningApp?.url ?? ""}
      />
    </div>
  );
}
