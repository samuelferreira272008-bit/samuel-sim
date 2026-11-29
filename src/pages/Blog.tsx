import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { BlogCard } from "@/components/blog/BlogCard";
import { Input } from "@/components/ui/input";
import { Search } from "lucide-react";
import { useSEO } from "@/lib/seo";
import { db, repoTypeLabel } from "@/lib/repo";
import { CURATED_POSTS } from "@/lib/curatedContent";

interface CategoryRow {
  id: string;
  name: string;
}

interface PostQueryRow {
  id: string;
  title: string;
  slug: string;
  excerpt: string | null;
  cover_image: string | null;
  access_level?: string | null;
  created_at: string;
  categories?: { name?: string | null } | null;
}

interface RepoQueryRow {
  id: string;
  title: string;
  type: string;
  description?: string | null;
  body?: string | null;
  thumbnail_url?: string | null;
  gallery?: string[] | null;
  is_premium?: boolean | null;
  created_at: string;
  categories?: { name?: string | null } | null;
}

interface BlogFeedEntry {
  id: string;
  title: string;
  slug: string;
  excerpt: string | null;
  coverImage: string | null;
  category: string | null;
  accessLevel: string;
  createdAt: string;
  typeBadge: string | null;
  href: string;
}

export default function Blog() {
  useSEO({
    title: "Blog — Samuel Simão",
    description: "Artigos, projetos publicados, conteúdos, tutoriais e reflexões sobre tecnologia.",
  });
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);
  const [search, setSearch] = useState("");

  const { data: categories = [] } = useQuery({
    queryKey: ["categories"],
    queryFn: async () => {
      const { data, error } = await supabase.from("categories").select("*").order("name");
      if (error) throw error;
      return data;
    },
  });

  const { data: feed = [], isLoading } = useQuery({
    queryKey: ["blog-unified-feed", selectedCategory],
    queryFn: async () => {
      let postsQuery = supabase
        .from("posts")
        .select("*, categories:category_id(name)")
        .eq("published", true)
        .order("created_at", { ascending: false });

      let repoQuery = db
        .from("content_items")
        .select("*, categories:category_id(name)")
        .in("type", ["project", "content"])
        .eq("status", "published")
        .order("created_at", { ascending: false });

      if (selectedCategory) {
        postsQuery = postsQuery.eq("category_id", selectedCategory);
        repoQuery = repoQuery.eq("category_id", selectedCategory);
      }

      const [postsRes, repoRes] = await Promise.all([postsQuery, repoQuery]);

      const selectedCatObj = (categories as CategoryRow[]).find((c) => c.id === selectedCategory);
      const selectedCatName = selectedCatObj ? selectedCatObj.name.toLowerCase() : null;

      const curatedEntries: BlogFeedEntry[] = CURATED_POSTS.filter((p) => {
        if (!selectedCatName) return true;
        return p.category.toLowerCase() === selectedCatName;
      }).map((p) => ({
        id: p.id,
        title: p.title,
        slug: p.slug,
        excerpt: p.excerpt,
        coverImage: p.coverImage,
        category: p.category,
        accessLevel: p.accessLevel,
        createdAt: p.createdAt,
        typeBadge: "Artigo",
        href: `/blog/${p.slug}`,
      }));

      const postEntries: BlogFeedEntry[] = ((postsRes.data ?? []) as PostQueryRow[]).map((p) => ({
        id: `post-${p.id}`,
        title: p.title,
        slug: p.slug,
        excerpt: p.excerpt,
        coverImage: p.cover_image,
        category: p.categories?.name ?? null,
        accessLevel: p.access_level ?? "public",
        createdAt: p.created_at,
        typeBadge: "Artigo",
        href: `/blog/${p.slug}`,
      }));

      const repoEntries: BlogFeedEntry[] = ((repoRes.data ?? []) as RepoQueryRow[]).map((it) => ({
        id: `repo-${it.id}`,
        title: it.title,
        slug: it.id,
        excerpt: it.description ?? (it.body ? String(it.body).slice(0, 160) : null),
        coverImage: it.thumbnail_url ?? it.gallery?.[0] ?? null,
        category: it.categories?.name ?? null,
        accessLevel: it.is_premium ? "premium" : "public",
        createdAt: it.created_at,
        typeBadge: repoTypeLabel[it.type] ?? it.type,
        href: `/blog/${it.id}`,
      }));

      // Combine and deduplicate by slug (DB posts take precedence so synced UUID posts are canonical)
      const combined = [...postEntries, ...curatedEntries, ...repoEntries];
      const seen = new Set<string>();
      const deduplicated = combined.filter((entry) => {
        if (seen.has(entry.slug)) return false;
        seen.add(entry.slug);
        return true;
      });

      return deduplicated.sort(
        (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
      );
    },
  });

  const filtered = (feed as BlogFeedEntry[]).filter(
    (p) =>
      p.title.toLowerCase().includes(search.toLowerCase()) ||
      (p.excerpt && p.excerpt.toLowerCase().includes(search.toLowerCase())),
  );

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:py-16 sm:px-6 lg:px-8">
      <div className="mb-8 sm:mb-10">
        <h1 className="font-display text-3xl sm:text-5xl font-extrabold tracking-tight text-foreground">Blog</h1>
        <p className="mt-2.5 max-w-[60ch] text-base sm:text-lg text-muted-foreground">
          Artigos, projetos publicados, conteúdos e reflexões sobre tecnologia e desenvolvimento.
        </p>
      </div>

      {/* Search & Filters */}
      <div className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative w-full sm:max-w-sm flex-1">
          <Search className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            placeholder="Pesquisar artigos, projetos e conteúdos..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="h-11 sm:h-10 rounded-xl pl-10"
          />
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setSelectedCategory(null)}
            className={`inline-flex min-h-[44px] sm:min-h-[34px] items-center rounded-lg border px-3.5 py-1.5 text-xs font-medium transition-[color,background-color,border-color,transform] duration-150 ease-out-emil active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
              selectedCategory === null
                ? "border-foreground bg-foreground text-background"
                : "border-border bg-background text-muted-foreground hover:border-foreground/40 hover:text-foreground"
            }`}
          >
            Todos
          </button>
          {(categories as CategoryRow[]).map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => setSelectedCategory(cat.id)}
              className={`inline-flex min-h-[44px] sm:min-h-[34px] items-center rounded-lg border px-3.5 py-1.5 text-xs font-medium transition-[color,background-color,border-color,transform] duration-150 ease-out-emil active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                selectedCategory === cat.id
                  ? "border-foreground bg-foreground text-background"
                  : "border-border bg-background text-muted-foreground hover:border-foreground/40 hover:text-foreground"
              }`}
            >
              {cat.name}
            </button>
          ))}
        </div>
      </div>

      {/* Posts Grid */}
      {isLoading ? (
        <div className="grid gap-4 sm:gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <div key={i} className="h-80 animate-pulse rounded-2xl bg-muted" />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="py-16 sm:py-20 text-center">
          <p className="text-lg text-muted-foreground">Nenhuma publicação encontrada.</p>
        </div>
      ) : (
        <div className="grid gap-4 sm:gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((post) => (
            <BlogCard
              key={post.id}
              title={post.title}
              slug={post.slug}
              excerpt={post.excerpt}
              coverImage={post.coverImage}
              category={post.category}
              accessLevel={post.accessLevel}
              createdAt={post.createdAt}
              typeBadge={post.typeBadge}
              href={post.href}
            />
          ))}
        </div>
      )}
    </div>
  );
}
