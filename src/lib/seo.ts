import { useEffect } from "react";

export type BreadcrumbItem = {
  name: string;
  path: string;
};

export type SEOOptions = {
  title: string;
  description?: string;
  canonical?: string;
  image?: string | null;
  type?: "website" | "article" | "product";
  noindex?: boolean;
  author?: string;
  publishedTime?: string;
  modifiedTime?: string;
  breadcrumbs?: BreadcrumbItem[];
  jsonLd?: Record<string, unknown> | Record<string, unknown>[];
};

const DEFAULT_ORIGIN = "https://samuel-sim.lovable.app";
const DEFAULT_TITLE = "Samuel Simão — Tecnologia, Software & Automação";
const DEFAULT_DESCRIPTION =
  "Plataforma oficial de Samuel Simão: aplicações web, projetos de robótica e software, ferramentas, produtos digitais e artigos práticos sobre tecnologia.";
const DEFAULT_IMAGE =
  "https://pub-bb2e103a32db4e198524a2e9ed8f35b4.r2.dev/f532055f-7af3-4c07-a111-be059db63d48/id-preview-f856f29e--1c48bd6f-9db4-4b93-9251-f34489991c6d.lovable.app-1775861842621.png";

const CANONICAL_ALIASES: Record<string, string> = {
  "/comprar": "/produtos",
  "/pricing": "/patrocinar",
  "/precos": "/patrocinar",
  "/planos": "/patrocinar",
  "/admin/perfil": "/admin/settings",
};

const NOINDEX_PREFIXES = [
  "/admin",
  "/dashboard",
  "/perfil",
  "/conteudo",
  "/compras",
  "/certificados",
  "/configuracoes",
  "/assistente",
  "/login",
  "/register",
  "/search",
];

type RouteMetaEntry = Omit<SEOOptions, "canonical" | "jsonLd" | "breadcrumbs"> & {
  label?: string;
};

const STATIC_ROUTE_METADATA: Record<string, RouteMetaEntry> = {
  "/": {
    title: DEFAULT_TITLE,
    description:
      "Criador de tecnologia, software e ferramentas digitais em Luanda, Angola. Aplicações web, robótica prática e artigos objetivos.",
    type: "website",
  },
  "/sobre": {
    title: "Sobre — Samuel Simão",
    label: "Sobre",
    description:
      "Conheça o meu percurso em Eletrónica, Telecomunicações e Engenharia de Software, os meus princípios e os projetos que construo.",
    type: "website",
  },
  "/apps": {
    title: "Apps & Programas — Samuel Simão",
    label: "Apps & Programas",
    description:
      "Aplicações web e softwares construídos por Samuel Simão prontos para executar diretamente no navegador ou transferir.",
    type: "website",
  },
  "/projetos": {
    title: "Projetos & Engenharia — Samuel Simão",
    label: "Projetos",
    description:
      "Portfólio de projetos de robótica, automação, hardware e plataformas web como o REPI Rover, Pafiworky e Samuka Play.",
    type: "website",
  },
  "/conteudos": {
    title: "Conteúdos — Samuel Simão",
    label: "Conteúdos",
    description:
      "Artigos técnicos, guias práticos, materiais de estudo e recursos educativos publicados por Samuel Simão.",
    type: "website",
  },
  "/produtos": {
    title: "Produtos & Serviços — Samuel Simão",
    label: "Produtos",
    description:
      "Templates, guias práticos e consultoria técnica com pagamento rápido via Multicaixa Express, BAI Direto e PayPal.",
    type: "website",
  },
  "/ferramentas": {
    title: "Ferramentas Recomendadas — Samuel Simão",
    label: "Ferramentas",
    description:
      "Coleção curada das ferramentas digitais, motores de IA e utilitários que utilizo diariamente para construir projetos.",
    type: "website",
  },
  "/lab": {
    title: "Lab Experimental — Samuel Simão",
    label: "Lab",
    description:
      "Experiências em curso, pipelines de automação com IA e protótipos interativos em fase de validação.",
    type: "website",
  },
  "/blog": {
    title: "Blog & Artigos — Samuel Simão",
    label: "Blog",
    description:
      "Artigos práticos sobre tecnologia, inteligência artificial, funcionamento da Internet, engenharia e visão de negócio.",
    type: "website",
  },
  "/empresas": {
    title: "Empresas & Marcas — Samuel Simão",
    label: "Empresas",
    description: "Negócios, produtos e organizações integradas sob o ecossistema Samuel Simão.",
    type: "website",
  },
  "/comunidade": {
    title: "Comunidade — Samuel Simão",
    label: "Comunidade",
    description:
      "Espaço de conversa, partilha de aprendizagem e networking entre criadores e entusiastas de tecnologia.",
    type: "website",
  },
  "/patrocinar": {
    title: "Planos & Patrocínio — Samuel Simão",
    label: "Planos & Patrocínio",
    description:
      "Apoia a criação independente de tecnologia, software livre e formação. Compara os planos de patrocínio.",
    type: "website",
  },
  "/contacto": {
    title: "Contacto — Samuel Simão",
    label: "Contacto",
    description: "Envia uma mensagem direta, solicita orçamento de software ou entra em contacto via WhatsApp.",
    type: "website",
  },
  "/termos": {
    title: "Termos de Utilização — Samuel Simão",
    label: "Termos de Utilização",
    description: "Termos e condições gerais de utilização da plataforma oficial de Samuel Simão.",
    type: "website",
  },
  "/privacidade": {
    title: "Política de Privacidade — Samuel Simão",
    label: "Política de Privacidade",
    description: "Política de privacidade e tratamento de dados pessoais na plataforma de Samuel Simão.",
    type: "website",
  },
  "/search": {
    title: "Pesquisa — Samuel Simão",
    description: "Pesquisa artigos, aplicações, projetos e produtos digitais na plataforma Samuel Simão.",
    noindex: true,
  },
  "/login": {
    title: "Login — Samuel Simão",
    description: "Inicia sessão na tua conta da plataforma Samuel Simão.",
    noindex: true,
  },
  "/register": {
    title: "Registar — Samuel Simão",
    description: "Cria uma conta para aceder a conteúdos exclusivos, downloads e compras.",
    noindex: true,
  },
};

export function normalizeCanonicalPath(pathname: string): string {
  const clean = pathname.length > 1 ? pathname.replace(/\/+$/, "") : "/";
  return CANONICAL_ALIASES[clean] ?? clean;
}

export function resolveRouteMetadata(pathname: string, origin?: string): SEOOptions {
  const resolvedOrigin =
    origin ?? (typeof window !== "undefined" ? window.location.origin : DEFAULT_ORIGIN);
  const canonicalPath = normalizeCanonicalPath(pathname || "/");
  const canonical = `${resolvedOrigin}${canonicalPath}`;

  if (STATIC_ROUTE_METADATA[canonicalPath]) {
    const entry = STATIC_ROUTE_METADATA[canonicalPath];
    return {
      ...entry,
      canonical,
      breadcrumbs:
        canonicalPath !== "/" && !entry.noindex && entry.label
          ? [
              { name: "Início", path: "/" },
              { name: entry.label, path: canonicalPath },
            ]
          : undefined,
    };
  }

  if (NOINDEX_PREFIXES.some((prefix) => canonicalPath === prefix || canonicalPath.startsWith(`${prefix}/`))) {
    const isAdmin = canonicalPath.startsWith("/admin");
    return {
      title: isAdmin ? "Administração — Samuel Simão" : "Painel — Samuel Simão",
      description: DEFAULT_DESCRIPTION,
      canonical,
      noindex: true,
    };
  }

  if (canonicalPath.startsWith("/blog/")) {
    return {
      title: "Artigo — Blog Samuel Simão",
      description: STATIC_ROUTE_METADATA["/blog"].description,
      canonical,
      type: "article",
    };
  }

  if (canonicalPath.startsWith("/produtos/")) {
    return {
      title: "Produto — Loja Samuel Simão",
      description: STATIC_ROUTE_METADATA["/produtos"].description,
      canonical,
      type: "product",
    };
  }

  if (
    canonicalPath.startsWith("/apps/") ||
    canonicalPath.startsWith("/projetos/") ||
    canonicalPath.startsWith("/conteudos/") ||
    canonicalPath.startsWith("/ferramentas/") ||
    canonicalPath.startsWith("/lab/")
  ) {
    const section = `/${canonicalPath.split("/")[1]}`;
    return {
      title: STATIC_ROUTE_METADATA[section]?.title ?? DEFAULT_TITLE,
      description: STATIC_ROUTE_METADATA[section]?.description ?? DEFAULT_DESCRIPTION,
      canonical,
      type: section === "/projetos" || section === "/conteudos" ? "article" : "website",
    };
  }

  if (canonicalPath.startsWith("/empresas/")) {
    return {
      title: "Empresa — Ecossistema Samuel Simão",
      description: STATIC_ROUTE_METADATA["/empresas"].description,
      canonical,
      type: "website",
    };
  }

  return {
    title: "Página não encontrada — Samuel Simão",
    description: DEFAULT_DESCRIPTION,
    canonical,
    noindex: true,
  };
}

function upsertMeta(selector: string, attr: "name" | "property", key: string, content: string) {
  let el = document.head.querySelector<HTMLMetaElement>(selector);
  if (!el) {
    el = document.createElement("meta");
    el.setAttribute(attr, key);
    document.head.appendChild(el);
  }
  el.content = content;
}

function removeMeta(selector: string) {
  const el = document.head.querySelector<HTMLMetaElement>(selector);
  if (el) el.remove();
}

function normalizeUrl(rawUrl: string): string {
  try {
    const parsed = new URL(rawUrl);
    const cleanPath = normalizeCanonicalPath(parsed.pathname);
    return `${parsed.origin}${cleanPath}`;
  } catch {
    return rawUrl;
  }
}

export function applyDocumentMetadata({
  title,
  description,
  canonical,
  image,
  type = "website",
  noindex = false,
  author = "Samuel Simão",
  publishedTime,
  modifiedTime,
  breadcrumbs,
  jsonLd,
}: SEOOptions) {
  if (typeof document === "undefined") return;

  const rawDesc = description?.trim() || DEFAULT_DESCRIPTION;
  const fullTitle = title.length > 60 ? `${title.slice(0, 57).trim()}…` : title;
  const desc = rawDesc.length > 160 ? `${rawDesc.slice(0, 157).trim()}…` : rawDesc;
  const ogImage = image || DEFAULT_IMAGE;
  const origin = typeof window !== "undefined" ? window.location.origin : DEFAULT_ORIGIN;
  const rawUrl = canonical ?? (typeof window !== "undefined" ? origin + window.location.pathname : origin);
  const url = normalizeUrl(rawUrl);

  document.title = fullTitle;
  upsertMeta('meta[name="description"]', "name", "description", desc);
  upsertMeta('meta[name="author"]', "name", "author", author);
  upsertMeta(
    'meta[name="robots"]',
    "name",
    "robots",
    noindex
      ? "noindex, nofollow"
      : "index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1",
  );

  upsertMeta('meta[property="og:title"]', "property", "og:title", fullTitle);
  upsertMeta('meta[property="og:description"]', "property", "og:description", desc);
  upsertMeta('meta[property="og:type"]', "property", "og:type", type);
  upsertMeta('meta[property="og:site_name"]', "property", "og:site_name", "Samuel Simão");
  if (url) {
    upsertMeta('meta[property="og:url"]', "property", "og:url", url);
  }
  upsertMeta('meta[property="og:image"]', "property", "og:image", ogImage);
  upsertMeta('meta[property="og:image:alt"]', "property", "og:image:alt", fullTitle);

  if (type === "article" && publishedTime) {
    upsertMeta('meta[property="article:published_time"]', "property", "article:published_time", publishedTime);
  } else {
    removeMeta('meta[property="article:published_time"]');
  }

  if (type === "article" && modifiedTime) {
    upsertMeta('meta[property="article:modified_time"]', "property", "article:modified_time", modifiedTime);
  } else {
    removeMeta('meta[property="article:modified_time"]');
  }

  upsertMeta('meta[name="twitter:card"]', "name", "twitter:card", "summary_large_image");
  upsertMeta('meta[name="twitter:site"]', "name", "twitter:site", "@SamuelSimao");
  upsertMeta('meta[name="twitter:title"]', "name", "twitter:title", fullTitle);
  upsertMeta('meta[name="twitter:description"]', "name", "twitter:description", desc);
  upsertMeta('meta[name="twitter:image"]', "name", "twitter:image", ogImage);

  let link = document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]');
  if (!link) {
    link = document.createElement("link");
    link.rel = "canonical";
    document.head.appendChild(link);
  }
  if (url) link.href = url;

  const graphNodes: Record<string, unknown>[] = [];
  if (jsonLd) {
    const items = Array.isArray(jsonLd) ? jsonLd : [jsonLd];
    for (const node of items) {
      if (Array.isArray((node as Record<string, unknown>)["@graph"])) {
        const inner = (node as Record<string, unknown>)["@graph"] as Record<string, unknown>[];
        graphNodes.push(...inner);
      } else {
        const { "@context": _ctx, ...rest } = node;
        graphNodes.push(rest);
      }
    }
  }

  if (breadcrumbs && breadcrumbs.length > 0 && !noindex) {
    graphNodes.push({
      "@type": "BreadcrumbList",
      itemListElement: breadcrumbs.map((b, idx) => ({
        "@type": "ListItem",
        position: idx + 1,
        name: b.name,
        item: `${origin}${b.path === "/" ? "/" : b.path.replace(/\/+$/, "")}`,
      })),
    });
  }

  let script = document.head.querySelector<HTMLScriptElement>("script#dynamic-seo-jsonld");
  if (graphNodes.length > 0 && !noindex) {
    if (!script) {
      script = document.createElement("script");
      script.id = "dynamic-seo-jsonld";
      script.type = "application/ld+json";
      document.head.appendChild(script);
    }
    script.textContent = JSON.stringify({
      "@context": "https://schema.org",
      "@graph": graphNodes,
    });
  } else if (script) {
    script.remove();
  }
}

export function useSEO({
  title,
  description,
  canonical,
  image,
  type = "website",
  noindex = false,
  author = "Samuel Simão",
  publishedTime,
  modifiedTime,
  breadcrumbs,
  jsonLd,
}: SEOOptions) {
  useEffect(() => {
    applyDocumentMetadata({
      title,
      description,
      canonical,
      image,
      type,
      noindex,
      author,
      publishedTime,
      modifiedTime,
      breadcrumbs,
      jsonLd,
    });
  }, [
    title,
    description,
    canonical,
    image,
    type,
    noindex,
    author,
    publishedTime,
    modifiedTime,
    breadcrumbs,
    jsonLd,
  ]);
}
