import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowRight,
  AppWindow,
  BookOpen,
  Building2,
  Code2,
  FlaskConical,
  Mail,
  MessageCircle,
  Package,
  Sparkles,
  Users,
  Wrench,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { useSEO } from "@/lib/seo";
import { ScrollCraftHero } from "@/components/visuals/ScrollCraftHero";
import { ScrollTraceRail, type TraceStop } from "@/components/visuals/ScrollTraceRail";
import { db, formatPrice, whatsappHref } from "@/lib/repo";
import { CURATED_LAB_ITEMS, CURATED_POSTS, CURATED_PRODUCTS, CURATED_PROJECTS } from "@/lib/curatedContent";

const socialLabels: Record<string, string> = {
  github: "GitHub",
  linkedin: "LinkedIn",
  youtube: "YouTube",
  instagram: "Instagram",
  twitter: "X",
  tiktok: "TikTok",
  facebook: "Facebook",
  website: "Website",
};

const traceStops: TraceStop[] = [
  { id: "visao", label: "Visão" },
  { id: "ecossistema", label: "Ecossistema" },
  { id: "obras", label: "Em destaque" },
  { id: "acesso", label: "Acesso" },
];

export default function Home() {
  const { data: profile } = useQuery({
    queryKey: ["site-profile"],
    queryFn: async () => (await db.from("site_profile").select("*").limit(1).maybeSingle()).data,
  });

  const { data: homeData } = useQuery({
    queryKey: ["home-showcase-data"],
    queryFn: async () => {
      const [{ data: contentRows }, { data: postRows }, { data: productRows }, { data: businessRows }] =
        await Promise.all([
          db
            .from("content_items")
            .select("id, title, type, description, thumbnail_url, status, created_at")
            .neq("status", "archived")
            .order("created_at", { ascending: false }),
          db
            .from("posts")
            .select("id, title, slug, excerpt, cover_image, created_at, categories:category_id(name)")
            .eq("published", true)
            .order("created_at", { ascending: false }),
          db
            .from("products")
            .select("id, name, description, price, currency, type, image_url, created_at")
            .eq("is_active", true)
            .order("created_at", { ascending: false }),
          db.from("businesses").select("id, name, slug, tagline").eq("is_published", true).order("sort_order"),
        ]);

      const activeContent = (contentRows ?? []) as Array<{
        id: string;
        title?: string | null;
        type?: string | null;
        description?: string | null;
        thumbnail_url?: string | null;
        status?: string | null;
      }>;

      const contentTitles = new Set<string>(
        [...activeContent, ...CURATED_PROJECTS, ...CURATED_LAB_ITEMS].map((i) =>
          (i.title || "").trim().toLowerCase(),
        ),
      );
      const postSlugs = new Set<string>(
        [...((postRows ?? []) as Array<{ id?: string; slug?: string | null }>), ...CURATED_POSTS].map((p) =>
          (p.slug || p.id || "").trim().toLowerCase(),
        ),
      );
      const productNames = new Set<string>(
        [...((productRows ?? []) as Array<{ name?: string | null }>), ...CURATED_PRODUCTS].map((p) =>
          (p.name || "").trim().toLowerCase(),
        ),
      );

      const apps = activeContent.filter((i) => i.type === "app").slice(0, 3);
      const spotlightApp = apps[0];
      const featuredProject =
        activeContent.find((i) => i.type === "project") ??
        (CURATED_PROJECTS[0]
          ? {
              id: CURATED_PROJECTS[0].id,
              title: CURATED_PROJECTS[0].title,
              description: CURATED_PROJECTS[0].description,
              thumbnail_url: CURATED_PROJECTS[0].thumbnail_url,
            }
          : null);

      const featuredPost =
        (postRows ?? [])[0] ??
        (CURATED_POSTS[0]
          ? {
              id: CURATED_POSTS[0].id,
              title: CURATED_POSTS[0].title,
              slug: CURATED_POSTS[0].slug,
              excerpt: CURATED_POSTS[0].excerpt,
              cover_image: CURATED_POSTS[0].coverImage,
              categories: { name: CURATED_POSTS[0].category },
            }
          : null);

      const featuredProduct = (productRows ?? [])[0] ?? CURATED_PRODUCTS[0] ?? null;

      return {
        metrics: {
          itemsCount: contentTitles.size,
          postsCount: postSlugs.size,
          productsCount: productNames.size,
          businessesCount: (businessRows ?? []).length,
        },
        apps,
        spotlight: spotlightApp
          ? {
              id: spotlightApp.id,
              title: spotlightApp.title || "App em destaque",
              subtitle: spotlightApp.description || "Executar aplicação diretamente no navegador",
              href: `/apps/${spotlightApp.id}`,
              kind: "Aplicação em destaque",
            }
          : featuredProject
            ? {
                id: featuredProject.id,
                title: featuredProject.title || "Projeto em destaque",
                subtitle: featuredProject.description || "Sistema e arquitetura digital em produção",
                href: `/projetos/${featuredProject.id}`,
                kind: "Projeto em destaque",
              }
            : null,
        featuredProject,
        featuredPost,
        featuredProduct,
        businessesCount: (businessRows ?? []).length,
      };
    },
  });

  const metrics = homeData?.metrics ?? {
    itemsCount: CURATED_PROJECTS.length + CURATED_LAB_ITEMS.length,
    postsCount: CURATED_POSTS.length,
    productsCount: CURATED_PRODUCTS.length,
    businessesCount: 0,
  };

  const fullName: string = profile?.full_name?.trim() || "Samuel Simão";
  const headline: string = profile?.headline?.trim() || "Tecnologia · Software · Automação";
  const bioSummary: string = profile?.bio?.trim()
    ? profile.bio
        .replace(/[#*_>`~-]/g, "")
        .split(/\n+/)
        .filter(Boolean)[0]
        ?.slice(0, 260) ?? ""
    : "Criador de tecnologia, software e ferramentas digitais em Luanda, Angola. Aplicações úteis, sistemas de automação e artigos práticos pensados para simplificar o trabalho técnico.";
  const location: string = profile?.location || "Luanda, Angola";
  const portraitUrl: string | null = Array.isArray(profile?.photos) && profile.photos[0] ? profile.photos[0] : null;
  const waLink = whatsappHref(profile?.whatsapp, `Olá ${fullName}!`);

  const socialEntries = Object.entries(profile?.social_links ?? {}).filter(
    ([, url]) => typeof url === "string" && url.trim().length > 0,
  ) as [string, string][];

  const origin = typeof window !== "undefined" ? window.location.origin : "https://samuel-sim.lovable.app";
  const sameAs = socialEntries.map(([, url]) => url);

  useSEO({
    title: `${fullName} · ${headline}`,
    description: bioSummary,
    jsonLd: [
      {
        "@type": "Person",
        "@id": `${origin}/#person`,
        name: fullName,
        jobTitle: headline,
        url: `${origin}/`,
        description: bioSummary,
        homeLocation: {
          "@type": "Place",
          name: location,
        },
        knowsAbout: [
          "Engenharia de Software",
          "Eletrónica e Telecomunicações",
          "Robótica",
          "Automação",
          "Inteligência Artificial",
        ],
        ...(sameAs.length > 0 ? { sameAs } : {}),
      },
      {
        "@type": "WebSite",
        "@id": `${origin}/#website`,
        name: fullName,
        url: `${origin}/`,
        inLanguage: "pt",
        publisher: { "@id": `${origin}/#person` },
        potentialAction: {
          "@type": "SearchAction",
          target: `${origin}/blog?q={search_term_string}`,
          "query-input": "required name=search_term_string",
        },
      },
    ],
  });

  const appsPreview = homeData?.apps ?? [];
  const featuredProject = homeData?.featuredProject;
  const featuredPost = homeData?.featuredPost;
  const featuredProduct = homeData?.featuredProduct;

  return (
    <>
      <ScrollTraceRail stops={traceStops} />

      {/* 1. Dimensional Layered Hero */}
      <ScrollCraftHero
        fullName={fullName}
        headline={headline}
        bioSummary={bioSummary}
        location={location}
        contactEmail={profile?.contact_email}
        waLink={waLink}
        socialEntries={socialEntries}
        socialLabels={socialLabels}
        portraitUrl={portraitUrl}
        spotlight={homeData?.spotlight}
        metrics={metrics}
      />

      {/* 2. Asymmetric Bento Ecosystem */}
      <section id="ecossistema" className="mx-auto max-w-7xl px-4 py-14 sm:px-6 sm:py-20 lg:px-8 lg:py-24">
        <div className="max-w-2xl">
          <h2 className="font-display text-3xl font-bold tracking-tight text-foreground sm:text-4xl lg:text-5xl">
            Um ecossistema construído em código e prática
          </h2>
          <p className="mt-3 text-base text-muted-foreground sm:text-lg">
            Cada área reúne ferramentas reais, código aberto, publicações técnicas e serviços diretos num único espaço.
          </p>
        </div>

        <div className="mt-8 sm:mt-12 grid grid-cols-1 gap-4 sm:gap-5 sm:grid-cols-2 lg:grid-cols-12">
          {/* Primary Wide Spotlight: Apps & Programas (7 cols) */}
          <Link
            to="/apps"
            className="group relative flex min-w-0 flex-col justify-between overflow-hidden rounded-2xl border border-border/80 bg-card p-6 sm:p-8 edge-light transition-[border-color,transform] duration-200 ease-out-emil hover:border-foreground/35 active:scale-[0.99] sm:col-span-2 lg:col-span-7"
          >
            <div>
              <div className="flex items-center justify-between gap-3">
                <div className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-border bg-secondary text-foreground">
                  <AppWindow className="h-5 w-5" />
                </div>
                <span className="font-mono text-xs text-muted-foreground tabular-nums">
                  Sandbox & Download
                </span>
              </div>
              <h3 className="mt-5 font-display text-2xl font-bold text-foreground">
                Apps & Programas
              </h3>
              <p className="mt-2 max-w-[52ch] text-sm leading-relaxed text-muted-foreground">
                Aplicações web executáveis diretamente no navegador e utilitários prontos para descarregar e integrar no dia a dia.
              </p>

              {appsPreview.length > 0 && (
                <div className="mt-5 divide-y divide-border/60 rounded-xl border border-border/60 bg-secondary/40">
                  {appsPreview.map((app) => (
                    <div key={app.id} className="flex items-center justify-between gap-3 px-4 py-2.5 text-sm">
                      <span className="truncate font-medium text-foreground">{app.title}</span>
                      <span className="shrink-0 font-mono text-[11px] text-muted-foreground">Abrir</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
            <div className="mt-6 inline-flex items-center text-sm font-semibold text-foreground">
              Explorar Apps
              <ArrowRight className="ml-1.5 h-4 w-4 transition-transform duration-150 ease-out-emil group-hover:translate-x-1" />
            </div>
          </Link>

          {/* Inverted High-Contrast Card: Projetos (5 cols) */}
          <Link
            to="/projetos"
            className="group relative flex min-w-0 flex-col justify-between overflow-hidden rounded-2xl border border-foreground bg-foreground p-6 sm:p-8 text-background transition-[opacity,transform] duration-200 ease-out-emil hover:opacity-95 active:scale-[0.99] sm:col-span-2 lg:col-span-5"
          >
            <div>
              <div className="flex items-center justify-between gap-3">
                <div className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-background/12 text-background">
                  <Code2 className="h-5 w-5" />
                </div>
                <span className="font-mono text-xs text-background/70">Engenharia & Robótica</span>
              </div>
              <h3 className="mt-5 font-display text-2xl font-bold text-background">
                Projetos em Produção
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-background/80">
                Sistemas digitais, protótipos eletrónicos como o REPI Rover e automações criadas com foco em fiabilidade real.
              </p>
            </div>
            <div className="mt-6 inline-flex items-center text-sm font-semibold text-background">
              Ver Portfólio
              <ArrowRight className="ml-1.5 h-4 w-4 transition-transform duration-150 ease-out-emil group-hover:translate-x-1" />
            </div>
          </Link>

          {/* Row 2: 3 Balanced Columns (4 cols each on desktop, 2-up on tablet) */}
          <Link
            to="/produtos"
            className="group flex min-w-0 flex-col justify-between rounded-2xl border border-border/80 bg-card p-6 edge-light transition-[border-color,transform] duration-200 ease-out-emil hover:border-foreground/35 active:scale-[0.99] lg:col-span-4"
          >
            <div>
              <div className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-border bg-secondary text-foreground">
                <Package className="h-5 w-5" />
              </div>
              <h3 className="mt-4 font-display text-xl font-bold text-foreground">Produtos & Loja</h3>
              <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                Templates, soluções digitais e hardware com pagamento via Multicaixa Express, BAI Direto e PayPal.
              </p>
            </div>
            <div className="mt-5 inline-flex items-center text-sm font-medium text-foreground">
              Ver vitrine
              <ArrowRight className="ml-1.5 h-4 w-4 transition-transform duration-150 ease-out-emil group-hover:translate-x-1" />
            </div>
          </Link>

          <Link
            to="/blog"
            className="group flex min-w-0 flex-col justify-between rounded-2xl border border-border/80 bg-card p-6 edge-light transition-[border-color,transform] duration-200 ease-out-emil hover:border-foreground/35 active:scale-[0.99] lg:col-span-4"
          >
            <div>
              <div className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-border bg-secondary text-foreground">
                <BookOpen className="h-5 w-5" />
              </div>
              <h3 className="mt-4 font-display text-xl font-bold text-foreground">Blog & Artigos</h3>
              <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                Tutoriais práticos, notas de arquitetura, eletrónica aplicada e reflexões diretas sobre tecnologia.
              </p>
            </div>
            <div className="mt-5 inline-flex items-center text-sm font-medium text-foreground">
              Ler publicações
              <ArrowRight className="ml-1.5 h-4 w-4 transition-transform duration-150 ease-out-emil group-hover:translate-x-1" />
            </div>
          </Link>

          <div className="flex min-w-0 flex-col justify-between rounded-2xl border border-border/80 bg-secondary/40 p-6 sm:col-span-2 lg:col-span-4">
            <div>
              <div className="flex items-center gap-2 text-foreground">
                <FlaskConical className="h-5 w-5" />
                <Wrench className="h-5 w-5 text-muted-foreground" />
              </div>
              <h3 className="mt-4 font-display text-xl font-bold text-foreground">Lab & Ferramentas</h3>
              <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                Experiências em estado alpha, protótipos de investigação e utilitários recomendados para programadores.
              </p>
            </div>
            <div className="mt-5 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm font-medium">
              <Link to="/lab" className="inline-flex min-h-[36px] items-center text-foreground hover:underline">
                Abrir Lab <ArrowRight className="ml-1 h-3.5 w-3.5" />
              </Link>
              <span aria-hidden="true" className="text-border">·</span>
              <Link to="/ferramentas" className="inline-flex min-h-[36px] items-center text-muted-foreground hover:text-foreground">
                Ferramentas <ArrowRight className="ml-1 h-3.5 w-3.5" />
              </Link>
            </div>
          </div>

          {/* Row 3: 2 Complementary Halves (6 cols each) */}
          <Link
            to="/empresas"
            className="group flex min-w-0 items-start justify-between gap-4 rounded-2xl border border-border/80 bg-card p-6 edge-light transition-[border-color,transform] duration-200 ease-out-emil hover:border-foreground/35 active:scale-[0.99] lg:col-span-6"
          >
            <div className="min-w-0">
              <div className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-border bg-secondary text-foreground">
                <Building2 className="h-5 w-5" />
              </div>
              <h3 className="mt-4 font-display text-xl font-bold text-foreground">Empresas & Marcas</h3>
              <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">
                Iniciativas, negócios e organizações desenvolvidas com missão clara, produtos ligados e visão de longo prazo.
              </p>
            </div>
            <ArrowRight className="mt-1 h-5 w-5 shrink-0 text-muted-foreground transition-[transform,color] duration-150 ease-out-emil group-hover:translate-x-1 group-hover:text-foreground" />
          </Link>

          <div className="flex min-w-0 flex-col justify-between rounded-2xl border border-border/80 bg-card p-6 edge-light lg:col-span-6">
            <div className="flex items-start justify-between gap-4">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-border bg-secondary text-foreground">
                    <Users className="h-5 w-5" />
                  </span>
                  <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-border bg-secondary text-foreground">
                    <Sparkles className="h-5 w-5" />
                  </span>
                </div>
                <h3 className="mt-4 font-display text-xl font-bold text-foreground">Comunidade & Assistente IA</h3>
                <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">
                  Espaço de troca com outros criadores e assistente dedicado para explorar conteúdos da plataforma.
                </p>
              </div>
            </div>
            <div className="mt-5 flex flex-wrap items-center gap-4 text-sm font-medium">
              <Link to="/comunidade" className="inline-flex items-center text-foreground hover:underline">
                Comunidade <ArrowRight className="ml-1 h-3.5 w-3.5" />
              </Link>
              <span aria-hidden="true" className="text-border">·</span>
              <Link to="/assistente" className="inline-flex items-center text-muted-foreground hover:text-foreground">
                Abrir Assistente <ArrowRight className="ml-1 h-3.5 w-3.5" />
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* 3. Live Curated Showcase (Proof of Craft with Real Items) */}
      {(featuredProject || featuredPost || featuredProduct) && (
        <section id="obras" className="border-t border-border/60 bg-secondary/30">
          <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 sm:py-20 lg:px-8">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
              <div className="max-w-xl">
                <h2 className="font-display text-2xl font-bold tracking-tight text-foreground sm:text-3xl lg:text-4xl">
                  Trabalhos e publicações recentes
                </h2>
                <p className="mt-2 text-sm text-muted-foreground sm:text-base">
                  Uma amostra direta do que está publicado hoje entre software, escrita técnica e vitrine.
                </p>
              </div>
              <Link
                to="/blog"
                className="inline-flex items-center text-sm font-semibold text-foreground hover:underline"
              >
                Ver arquivo completo <ArrowRight className="ml-1.5 h-4 w-4" />
              </Link>
            </div>

            <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {featuredProject && (
                <Link
                  to={`/projetos/${featuredProject.id}`}
                  className="group flex flex-col overflow-hidden rounded-2xl border border-border/80 bg-card transition-[border-color,box-shadow] duration-200 ease-out-emil hover:border-foreground/35 hover:shadow-elegant"
                >
                  <div className="aspect-video overflow-hidden bg-muted">
                    {featuredProject.thumbnail_url ? (
                      <img
                        src={featuredProject.thumbnail_url}
                        alt={featuredProject.title || "Projeto"}
                        loading="lazy"
                        decoding="async"
                        className="h-full w-full object-cover hover-zoom"
                      />
                    ) : (
                      <div className="flex h-full items-center justify-center text-muted-foreground">
                        <Code2 className="h-8 w-8 opacity-40" />
                      </div>
                    )}
                  </div>
                  <div className="flex flex-1 flex-col justify-between p-5">
                    <div>
                      <p className="text-xs font-medium text-muted-foreground">Projeto · Engenharia</p>
                      <h3 className="mt-1.5 font-display text-lg font-bold text-foreground line-clamp-2">
                        {featuredProject.title}
                      </h3>
                      {featuredProject.description && (
                        <p className="mt-2 text-sm text-muted-foreground line-clamp-2">
                          {featuredProject.description}
                        </p>
                      )}
                    </div>
                    <span className="mt-4 inline-flex items-center text-xs font-semibold text-foreground">
                      Explorar projeto <ArrowRight className="ml-1 h-3.5 w-3.5 transition-transform group-hover:translate-x-1" />
                    </span>
                  </div>
                </Link>
              )}

              {featuredPost && (
                <Link
                  to={`/blog/${featuredPost.slug}`}
                  className="group flex flex-col overflow-hidden rounded-2xl border border-border/80 bg-card transition-[border-color,box-shadow] duration-200 ease-out-emil hover:border-foreground/35 hover:shadow-elegant"
                >
                  <div className="aspect-video overflow-hidden bg-muted">
                    {featuredPost.cover_image ? (
                      <img
                        src={featuredPost.cover_image}
                        alt={featuredPost.title}
                        loading="lazy"
                        decoding="async"
                        className="h-full w-full object-cover hover-zoom"
                      />
                    ) : (
                      <div className="flex h-full items-center justify-center text-muted-foreground">
                        <BookOpen className="h-8 w-8 opacity-40" />
                      </div>
                    )}
                  </div>
                  <div className="flex flex-1 flex-col justify-between p-5">
                    <div>
                      <p className="text-xs font-medium text-muted-foreground">
                        Artigo{featuredPost.categories?.name ? ` · ${featuredPost.categories.name}` : ""}
                      </p>
                      <h3 className="mt-1.5 font-display text-lg font-bold text-foreground line-clamp-2">
                        {featuredPost.title}
                      </h3>
                      {featuredPost.excerpt && (
                        <p className="mt-2 text-sm text-muted-foreground line-clamp-2">
                          {featuredPost.excerpt}
                        </p>
                      )}
                    </div>
                    <span className="mt-4 inline-flex items-center text-xs font-semibold text-foreground">
                      Ler artigo <ArrowRight className="ml-1 h-3.5 w-3.5 transition-transform group-hover:translate-x-1" />
                    </span>
                  </div>
                </Link>
              )}

              {featuredProduct && (
                <Link
                  to={`/produtos/${featuredProduct.id}`}
                  className="group flex flex-col overflow-hidden rounded-2xl border border-border/80 bg-card transition-[border-color,box-shadow] duration-200 ease-out-emil hover:border-foreground/35 hover:shadow-elegant"
                >
                  <div className="aspect-video overflow-hidden bg-muted">
                    {featuredProduct.image_url ? (
                      <img
                        src={featuredProduct.image_url}
                        alt={featuredProduct.name}
                        loading="lazy"
                        decoding="async"
                        className="h-full w-full object-cover hover-zoom"
                      />
                    ) : (
                      <div className="flex h-full items-center justify-center text-muted-foreground">
                        <Package className="h-8 w-8 opacity-40" />
                      </div>
                    )}
                  </div>
                  <div className="flex flex-1 flex-col justify-between p-5">
                    <div>
                      <p className="text-xs font-medium text-muted-foreground tabular-nums">
                        Produto · {formatPrice(featuredProduct.price, featuredProduct.currency ?? "AOA")}
                      </p>
                      <h3 className="mt-1.5 font-display text-lg font-bold text-foreground line-clamp-2">
                        {featuredProduct.name}
                      </h3>
                      {featuredProduct.description && (
                        <p className="mt-2 text-sm text-muted-foreground line-clamp-2">
                          {featuredProduct.description}
                        </p>
                      )}
                    </div>
                    <span className="mt-4 inline-flex items-center text-xs font-semibold text-foreground">
                      Ver produto <ArrowRight className="ml-1 h-3.5 w-3.5 transition-transform group-hover:translate-x-1" />
                    </span>
                  </div>
                </Link>
              )}
            </div>
          </div>
        </section>
      )}

      {/* 4. Resolving Conversion Band */}
      <section id="acesso" className="mx-auto max-w-7xl px-4 py-12 sm:px-6 sm:py-20 lg:px-8">
        <div className="relative overflow-hidden rounded-2xl sm:rounded-3xl border border-border bg-foreground px-5 py-9 text-background sm:px-14 sm:py-16">
          <div className="mx-auto flex max-w-3xl flex-col items-start justify-between gap-8 lg:max-w-none lg:flex-row lg:items-center">
            <div className="max-w-xl">
              <h2 className="font-display text-2xl font-bold tracking-tight text-background sm:text-4xl">
                Pronto para construir com estas ferramentas?
              </h2>
              <p className="mt-3 text-sm sm:text-base text-background/75 leading-relaxed">
                Cria a tua conta para aceder a conteúdos exclusivos, guardar compras e acompanhar novos lançamentos no Lab.
              </p>
            </div>
            <div className="flex w-full flex-col sm:w-auto sm:flex-row items-stretch sm:items-center gap-3 shrink-0">
              <Button
                asChild
                size="lg"
                variant="secondary"
                className="w-full sm:w-auto min-h-[46px] rounded-xl font-semibold text-foreground active:scale-[0.97]"
              >
                <Link to="/register">
                  Criar conta <ArrowRight className="ml-2 h-4 w-4" />
                </Link>
              </Button>
              {waLink ? (
                <Button
                  asChild
                  size="lg"
                  variant="outline"
                  className="w-full sm:w-auto min-h-[46px] rounded-xl border-background/25 bg-transparent text-background hover:bg-background/10 hover:text-background"
                >
                  <a href={waLink} target="_blank" rel="noopener noreferrer">
                    <MessageCircle className="mr-2 h-4 w-4" /> Falar por WhatsApp
                  </a>
                </Button>
              ) : (
                <Button
                  asChild
                  size="lg"
                  variant="outline"
                  className="w-full sm:w-auto min-h-[46px] rounded-xl border-background/25 bg-transparent text-background hover:bg-background/10 hover:text-background"
                >
                  <Link to="/contacto">
                    <Mail className="mr-2 h-4 w-4" /> Contacto direto
                  </Link>
                </Button>
              )}
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
