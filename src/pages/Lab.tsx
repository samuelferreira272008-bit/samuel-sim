import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { FlaskConical, ExternalLink, ArrowRight } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState } from "@/components/dashboard/EmptyState";
import { useSEO } from "@/lib/seo";
import { MediaBlock } from "@/components/media/MediaBlock";
import { GlowCard } from "@/components/visuals/GlowCard";
import { CURATED_LAB_ITEMS } from "@/lib/curatedContent";

const tierLabel: Record<string, string> = {
  wip: "Em desenvolvimento",
  alpha: "Alpha",
  beta: "Beta",
  published: "Estável",
};

interface LabItemRow {
  id: string;
  title: string;
  status: string;
  description?: string | null;
  thumbnail_url?: string | null;
  video_url?: string | null;
  transparent_thumbnail?: boolean | null;
  content_url?: string | null;
}

export default function Lab() {
  useSEO({
    title: "Lab — Samuel Simão",
    description: "Experiências, protótipos e ideias em desenvolvimento.",
  });

  const { data: items = [], isLoading } = useQuery({
    queryKey: ["lab"],
    queryFn: async () => {
      const { data } = await supabase
        .from("content_items")
        .select("*")
        .eq("type", "lab")
        .neq("status", "archived")
        .order("created_at", { ascending: false });

      const dbItems = data ?? [];
      const combined = [...CURATED_LAB_ITEMS, ...dbItems];
      const seen = new Set<string>();
      return combined.filter((it) => {
        const key = it.title.toLowerCase();
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      });
    },
  });

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:py-16 sm:px-6 lg:px-8 space-y-8 sm:space-y-10">
      <div>
        <h1 className="font-display text-3xl sm:text-5xl font-extrabold tracking-tight text-foreground">Lab</h1>
        <p className="mt-2.5 max-w-[60ch] text-base sm:text-lg text-muted-foreground">
          Experiências, protótipos e ideias em desenvolvimento.
        </p>
      </div>

      {/* Lab Experiment Items */}
      <div>
        {isLoading ? (
          <div className="grid gap-4 sm:gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {[1, 2, 3].map((i) => <Skeleton key={i} className="h-56 w-full rounded-2xl" />)}
          </div>
        ) : items.length === 0 ? (
          <EmptyState
            icon={FlaskConical}
            title="Lab vazio no momento"
            description="Sem experiências publicadas neste momento. Em breve novos protótipos."
          />
        ) : (
          <div className="grid gap-4 sm:gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {(items as LabItemRow[]).map((item) => (
              <GlowCard key={item.id} enableTilt={true} className="flex flex-col justify-between">
                {(item.thumbnail_url || item.video_url) && (
                  <MediaBlock
                    imageUrl={item.thumbnail_url}
                    videoUrl={item.video_url}
                    transparent={item.transparent_thumbnail}
                    fit={item.transparent_thumbnail ? "contain" : "cover"}
                    aspect="aspect-video"
                    rounded={false}
                  />
                )}
                <div className="p-5 flex-1 flex flex-col justify-between gap-4">
                  <div>
                    <p className="text-xs font-medium text-muted-foreground">
                      {tierLabel[item.status] ?? item.status}
                    </p>
                    <h3 className="mt-1 font-display text-base font-bold text-foreground">{item.title}</h3>
                    {item.description && (
                      <p className="line-clamp-3 text-sm text-muted-foreground leading-relaxed">
                        {item.description}
                      </p>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-2 pt-3 border-t border-border/40">
                    <Button variant="secondary" size="sm" asChild className="min-h-[44px] sm:min-h-[36px] flex-1 sm:flex-none rounded-xl">
                      <Link to={`/lab/${item.id}`}>
                        Detalhes <ArrowRight className="ml-1.5 h-3.5 w-3.5" />
                      </Link>
                    </Button>
                    {item.content_url && (
                      <Button variant="outline" size="sm" asChild className="min-h-[44px] sm:min-h-[36px] flex-1 sm:flex-none rounded-xl">
                        <a href={item.content_url} target={item.content_url.startsWith("/") ? "_self" : "_blank"} rel="noopener noreferrer">
                          Experimentar <ExternalLink className="ml-1.5 h-3.5 w-3.5" />
                        </a>
                      </Button>
                    )}
                  </div>
                </div>
              </GlowCard>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
