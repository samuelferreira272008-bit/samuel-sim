import { Link } from "react-router-dom";
import { Card, CardContent } from "@/components/ui/card";
import { Calendar, Lock } from "lucide-react";

interface BlogCardProps {
  title: string;
  slug: string;
  excerpt: string | null;
  coverImage: string | null;
  category: string | null;
  accessLevel: string;
  createdAt: string;
  href?: string;
  typeBadge?: string | null;
}

export function BlogCard({
  title,
  slug,
  excerpt,
  coverImage,
  category,
  accessLevel,
  createdAt,
  href,
  typeBadge,
}: BlogCardProps) {
  const date = new Date(createdAt).toLocaleDateString("pt-PT", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });

  const metaParts: string[] = [];
  if (typeBadge) metaParts.push(typeBadge);
  if (category) metaParts.push(category);

  return (
    <Link to={href ?? `/blog/${slug}`} className="block h-full">
      <Card className="group h-full overflow-hidden border-border/60 transition-[border-color,box-shadow] duration-200 ease-out-emil hover:border-foreground/30 hover:shadow-elegant">
        <div className="aspect-video w-full overflow-hidden bg-muted">
          {coverImage ? (
            <img
              src={coverImage}
              alt={title}
              loading="lazy"
              decoding="async"
              className="h-full w-full object-cover hover-zoom"
            />
          ) : (
            <div className="flex h-full items-center justify-center text-muted-foreground">
              <span className="text-4xl font-bold opacity-20">SS</span>
            </div>
          )}
        </div>
        <CardContent className="p-5">
          {(metaParts.length > 0 || accessLevel !== "public") && (
            <div className="mb-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs font-medium text-muted-foreground">
              {metaParts.map((part, idx) => (
                <span key={part} className="inline-flex items-center gap-2">
                  {idx > 0 && <span aria-hidden="true" className="text-border">·</span>}
                  <span>{part}</span>
                </span>
              ))}
              {accessLevel !== "public" && (
                <span className="inline-flex items-center gap-1 text-foreground">
                  {metaParts.length > 0 && <span aria-hidden="true" className="text-border mr-1">·</span>}
                  <Lock className="h-3 w-3" />
                  {accessLevel === "premium" ? "Premium" : "Restrito"}
                </span>
              )}
            </div>
          )}
          <h3 className="mb-2 font-display text-lg font-semibold text-foreground line-clamp-2 group-hover:text-primary transition-colors duration-150">
            {title}
          </h3>
          {excerpt && <p className="mb-3 text-sm text-muted-foreground line-clamp-2">{excerpt}</p>}
          <div className="flex items-center gap-1.5 text-xs text-muted-foreground tabular-nums">
            <Calendar className="h-3.5 w-3.5" />
            {date}
          </div>
        </CardContent>
      </Card>
    </Link>
  );
}
