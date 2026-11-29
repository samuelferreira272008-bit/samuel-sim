import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Globe, Mail, MapPin, MessageCircle } from "lucide-react";
import { db, whatsappHref } from "@/lib/repo";

const footerLinks = [
  { to: "/sobre", label: "Sobre" },
  { to: "/apps", label: "Apps & Programas" },
  { to: "/projetos", label: "Projetos" },
  { to: "/conteudos", label: "Conteúdos" },
  { to: "/produtos", label: "Produtos" },
  { to: "/empresas", label: "Empresas" },
  { to: "/ferramentas", label: "Ferramentas" },
  { to: "/lab", label: "Lab" },
  { to: "/patrocinar", label: "Planos & Patrocínio" },
  { to: "/blog", label: "Blog" },
  { to: "/contacto", label: "Contacto" },
];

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

export function Footer() {
  const { data: profile } = useQuery({
    queryKey: ["site-profile"],
    queryFn: async () => (await db.from("site_profile").select("*").limit(1).maybeSingle()).data,
  });

  const fullName: string = profile?.full_name?.trim() || "Samuel Simão";
  const headline: string =
    profile?.headline?.trim() || "Criador Digital, Developer e Educador";
  const location: string = profile?.location?.trim() || "Luanda, Angola";
  const waLink = whatsappHref(profile?.whatsapp, `Olá ${fullName}!`);
  const socialEntries = Object.entries(profile?.social_links ?? {}).filter(
    ([, url]) => typeof url === "string" && url.trim().length > 0,
  ) as [string, string][];

  return (
    <footer className="border-t border-border/60 bg-background">
      <div className="mx-auto max-w-7xl px-4 py-10 sm:py-12 sm:px-6 lg:px-8">
        <div className="grid gap-8 sm:grid-cols-2 lg:grid-cols-4">
          {/* Info */}
          <div className="min-w-0 space-y-3">
            <h3 className="font-display text-lg font-bold text-foreground">{fullName}</h3>
            <p className="text-sm text-muted-foreground leading-relaxed">
              {headline}. Construo ferramentas digitais, projetos práticos e conteúdos educativos pensados para simplificar a tecnologia.
            </p>
            <p className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
              <MapPin className="h-3.5 w-3.5 shrink-0 text-foreground" />
              <span>{location}</span>
            </p>
          </div>

          {/* Links */}
          <div className="min-w-0">
            <h4 className="text-sm font-semibold text-foreground">Plataforma</h4>
            <ul className="mt-2 grid grid-cols-2 gap-x-4 gap-y-0.5 sm:gap-y-2">
              {footerLinks.map((link) => (
                <li key={link.to}>
                  <Link
                    to={link.to}
                    className="inline-flex min-h-[44px] sm:min-h-0 items-center py-1 sm:py-0 text-sm text-muted-foreground transition-colors hover:text-foreground"
                  >
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          {/* Direct Channels & Social */}
          <div className="min-w-0">
            <h4 className="text-sm font-semibold text-foreground">Contacto & Redes</h4>
            <ul className="mt-2 space-y-0.5 sm:space-y-2 text-sm text-muted-foreground">
              {profile?.contact_email && (
                <li>
                  <a
                    href={`mailto:${profile.contact_email}`}
                    className="inline-flex max-w-full min-h-[44px] sm:min-h-0 items-center gap-2 py-1 sm:py-0 transition-colors hover:text-foreground"
                  >
                    <Mail className="h-3.5 w-3.5 shrink-0" />
                    <span className="min-w-0 [overflow-wrap:anywhere]">{profile.contact_email}</span>
                  </a>
                </li>
              )}
              {waLink && (
                <li>
                  <a
                    href={waLink}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-[44px] sm:min-h-0 items-center gap-2 py-1 sm:py-0 transition-colors hover:text-foreground"
                  >
                    <MessageCircle className="h-3.5 w-3.5 shrink-0" />
                    WhatsApp direto
                  </a>
                </li>
              )}
              {socialEntries.map(([key, url]) => (
                <li key={key}>
                  <a
                    href={url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-[44px] sm:min-h-0 items-center gap-2 py-1 sm:py-0 transition-colors hover:text-foreground"
                  >
                    <Globe className="h-3.5 w-3.5 shrink-0" />
                    {socialLabels[key] ?? key}
                  </a>
                </li>
              ))}
            </ul>
          </div>

          {/* Legal */}
          <div>
            <h4 className="text-sm font-semibold text-foreground">Legal</h4>
            <ul className="mt-2 space-y-0.5 sm:space-y-2">
              <li>
                <Link
                  to="/termos"
                  className="inline-flex min-h-[44px] sm:min-h-0 items-center py-1 sm:py-0 text-sm text-muted-foreground transition-colors hover:text-foreground"
                >
                  Termos de Uso
                </Link>
              </li>
              <li>
                <Link
                  to="/privacidade"
                  className="inline-flex min-h-[44px] sm:min-h-0 items-center py-1 sm:py-0 text-sm text-muted-foreground transition-colors hover:text-foreground"
                >
                  Política de Privacidade
                </Link>
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-8 border-t border-border/60 pt-6 text-center text-sm text-muted-foreground tabular-nums">
          © {new Date().getFullYear()} {fullName}. Todos os direitos reservados.
        </div>
      </div>
    </footer>
  );
}
