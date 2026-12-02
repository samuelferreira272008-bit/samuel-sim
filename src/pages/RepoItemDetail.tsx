import { useState, useEffect } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import {
  ArrowLeft,
  Download,
  ExternalLink,
  Play,
  AppWindow,
  Eye,
  Maximize2,
  Sparkles,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { MediaBlock } from "@/components/media/MediaBlock";
import { AppRunner } from "@/components/repo/AppRunner";
import { useSEO } from "@/lib/seo";
import { db, formatPrice, normalizeExternalUrl, repoTypeLabel, repoTypePath } from "@/lib/repo";
import { CURATED_PROJECTS, CURATED_LAB_ITEMS } from "@/lib/curatedContent";

export default function RepoItemDetail() {
  const { id } = useParams();
  const [searchParams] = useSearchParams();
  const autoRun = searchParams.get("run") === "true";

  const [active, setActive] = useState<string | null>(null);
  const [isRunning, setIsRunning] = useState(autoRun);

  const { data: it, isLoading } = useQuery({
    queryKey: ["repo-item", id],
    queryFn: async () => {
      const curated = [...CURATED_PROJECTS, ...CURATED_LAB_ITEMS].find((item) => item.id === id);
      if (curated) return curated;
      return (await db.from("content_items").select("*").eq("id", id).maybeSingle()).data;
    },
  });

  useEffect(() => {
    if (autoRun && it?.content_url) {
      setIsRunning(true);
    }
  }, [autoRun, it?.content_url]);

  const origin = typeof window !== "undefined" ? window.location.origin : "https://samuel-sim.lovable.app";
  const backPath = it ? repoTypePath[it.type] ?? "/" : "/";
  const backLabel = it ? repoTypeLabel[it.type] ?? "Repositório" : "Repositório";
  const canonicalUrl = it ? `${origin}${backPath}/${it.id}` : undefined;

  useSEO({
    title: it ? `${it.title} — Samuel Simão` : "Samuel Simão",
    description: it?.description ?? undefined,
    image: it?.thumbnail_url ?? it?.gallery?.[0] ?? null,
    type: it?.type === "content" || it?.type === "project" ? "article" : "website",
    breadcrumbs: it
      ? [
          { name: "Início", path: "/" },
          { name: backLabel, path: backPath },
          { name: it.title, path: `${backPath}/${it.id}` },
        ]
      : undefined,
    jsonLd: it
      ? {
          "@type": it.type === "app" ? "SoftwareApplication" : "CreativeWork",
          name: it.title,
          description: it.description ?? "",
          image: it.thumbnail_url ?? it.gallery?.[0] ?? undefined,
          url: canonicalUrl,
          author: { "@type": "Person", name: "Samuel Simão" },
          ...(it.type === "app"
            ? {
                applicationCategory: "UtilitiesApplication",
                operatingSystem: it.platforms || "All",
                softwareVersion: it.version || "1.0",
                offers: {
                  "@type": "Offer",
                  price: String(it.price ?? 0),
                  priceCurrency: "AOA",
                },
              }
            : {}),
        }
      : undefined,
  });

  if (isLoading)
    return (
      <div className="mx-auto max-w-5xl px-4 py-16">
        <Skeleton className="h-96 rounded-2xl" />
      </div>
    );
  if (!it)
    return (
      <div className="mx-auto max-w-5xl px-4 py-16 text-muted-foreground">
        Item não encontrado.
      </div>
    );

  const back = repoTypePath[it.type] ?? "/";
  const gallery: string[] = it.gallery ?? [];
  const isApp = it.type === "app";
  const paid = Number(it.price) > 0;
  const resolvedContentUrl = normalizeExternalUrl(it.content_url);
  const hasExecutableUrl = !!resolvedContentUrl;

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 sm:py-12 sm:px-6 lg:px-8">
      {/* Navigation breadcrumb */}
      <Link
        to={back}
        className="mb-4 sm:mb-6 inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground hover:text-foreground transition-colors min-h-[36px]"
      >
        <ArrowLeft className="h-4 w-4" /> {repoTypeLabel[it.type] ?? "Voltar"}
      </Link>

      {/* Metadata Bar */}
      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs font-medium text-muted-foreground tabular-nums">
        <span className="uppercase tracking-[0.18em] font-semibold">{repoTypeLabel[it.type] ?? it.type}</span>
        {isApp && (
          <>
            <span aria-hidden="true" className="text-border">·</span>
            <span className="font-semibold text-foreground">{formatPrice(it.price)}</span>
          </>
        )}
        {it.version && (
          <>
            <span aria-hidden="true" className="text-border">·</span>
            <span>v{it.version}</span>
          </>
        )}
        {it.platforms && (
          <>
            <span aria-hidden="true" className="text-border">·</span>
            <span>{it.platforms}</span>
          </>
        )}
        {hasExecutableUrl && (
          <>
            <span aria-hidden="true" className="text-border">·</span>
            <span className="inline-flex items-center gap-1 text-foreground">
              <AppWindow className="h-3.5 w-3.5" /> Executável por Iframe
            </span>
          </>
        )}
      </div>

      <h1 className="mt-3 text-2xl font-extrabold tracking-tight text-foreground sm:text-5xl break-words">
        {it.title}
      </h1>
      {it.description && (
        <p className="mt-3 sm:mt-4 text-base sm:text-lg leading-relaxed text-muted-foreground [overflow-wrap:anywhere]">{it.description}</p>
      )}

      {/* Main Action Buttons */}
      <div className="mt-6 sm:mt-8 flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
        {/* Run in Iframe button */}
        {hasExecutableUrl && (
          <Button
            size="lg"
            onClick={() => setIsRunning((r) => !r)}
            className="shadow-glow font-semibold min-h-[44px] w-full sm:w-auto justify-center"
          >
            {isRunning ? (
              <>
                <Eye className="mr-2 h-4 w-4" /> Ver Detalhes / Ocultar
              </>
            ) : (
              <>
                <Play className="mr-2 h-4 w-4 fill-current" /> Executar App na Plataforma
              </>
            )}
          </Button>
        )}

        {/* Download File */}
        {it.download_url && (!paid || !it.content_url) && (
          <Button size="lg" variant="outline" asChild className="min-h-[44px] w-full sm:w-auto justify-center">
            <a href={it.download_url} target="_blank" rel="noopener noreferrer" download>
              <Download className="mr-2 h-4 w-4" /> Download
            </a>
          </Button>
        )}

        {/* External Link */}
        {resolvedContentUrl && (
          <Button
            size="lg"
            variant={hasExecutableUrl && !isRunning ? "outline" : "secondary"}
            asChild
            className="min-h-[44px] w-full sm:w-auto justify-center"
          >
            <a href={resolvedContentUrl} target="_blank" rel="noopener noreferrer">
              <span>{isApp && paid ? "Comprar / Obter" : "Abrir em Nova Aba"}</span>
              <ExternalLink className="ml-2 h-4 w-4" />
            </a>
          </Button>
        )}
      </div>

      {/* Dedicated In-Page Iframe App Runner */}
      {hasExecutableUrl && isRunning && (
        <div className="mt-10 animate-in fade-in slide-in-from-top-4 duration-200 ease-out-emil">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <AppWindow className="h-4 w-4 shrink-0 text-foreground" />
              <h2 className="text-xs sm:text-sm font-semibold uppercase tracking-wider text-foreground truncate">
                Ambiente de Execução Ativo
              </h2>
            </div>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setIsRunning(false)}
              className="min-h-[36px] text-xs text-muted-foreground hover:text-foreground shrink-0"
            >
              Fechar Player
            </Button>
          </div>
          <AppRunner url={resolvedContentUrl} title={it.title} />
        </div>
      )}

      {/* Thumbnail or Video Media */}
      {(!isRunning || !hasExecutableUrl) && (it.video_url || it.thumbnail_url) && (
        <div className="mt-10">
          <MediaBlock
            imageUrl={it.thumbnail_url}
            videoUrl={it.video_url}
            transparent={it.transparent_thumbnail}
            fit={it.transparent_thumbnail ? "contain" : "cover"}
            aspect="aspect-video"
          />
        </div>
      )}

      {/* Screenshots Gallery */}
      {gallery.length > 0 && (
        <div className="mt-12">
          <h2 className="mb-4 text-xl font-semibold text-foreground">
            {isApp ? "Capturas de ecrã" : "Galeria"}
          </h2>
          {active && (
            <img
              src={active}
              alt=""
              className="mb-3 w-full rounded-2xl border border-border shadow-sm"
            />
          )}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {gallery.map((src) => (
              <button
                key={src}
                type="button"
                onClick={() => setActive(src)}
                className="group aspect-video overflow-hidden rounded-xl border border-border transition-[border-color,box-shadow] duration-150 ease-out-emil hover:border-foreground/50 hover:shadow-xs"
              >
                <img
                  src={src}
                  alt=""
                  loading="lazy"
                  decoding="async"
                  className="h-full w-full object-cover hover-zoom"
                />
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Release Notes */}
      {it.release_notes && (
        <div className="mt-12 rounded-2xl border border-border bg-card p-6">
          <h2 className="text-lg font-semibold text-foreground">Notas da versão</h2>
          <p className="mt-2 whitespace-pre-line text-sm text-muted-foreground leading-relaxed">
            {it.release_notes}
          </p>
        </div>
      )}

      {/* Markdown Body */}
      {it.body && (
        <article className="prose prose-neutral mt-12 max-w-none dark:prose-invert">
          <ReactMarkdown remarkPlugins={[remarkGfm]}>{it.body}</ReactMarkdown>
        </article>
      )}
    </div>
  );
}
