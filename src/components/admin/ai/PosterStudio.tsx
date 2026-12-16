import { useEffect, useState } from "react";
import { Check, Copy, Download, Image as ImageIcon, Link2, Loader2, Sparkles } from "lucide-react";
import {
  aiManagerApi,
  type AttachableTargets,
  type GeneratedPosterResponse,
  type PosterAspectRatio,
  type PosterStyle,
  type PosterTheme,
} from "@/lib/aiManagerApi";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { toast } from "@/hooks/use-toast";

interface PosterStudioProps {
  onPosterCreated: () => void;
}

export function PosterStudio({ onPosterCreated }: PosterStudioProps) {
  const [prompt, setPrompt] = useState("");
  const [title, setTitle] = useState("");
  const [subtitle, setSubtitle] = useState("");
  const [badge, setBadge] = useState("");
  const [aspectRatio, setAspectRatio] = useState<PosterAspectRatio>("16:9");
  const [style, setStyle] = useState<PosterStyle>("editorial_mono");
  const [theme, setTheme] = useState<PosterTheme>("dark");

  const [generating, setGenerating] = useState(false);
  const [poster, setPoster] = useState<GeneratedPosterResponse | null>(null);
  const [copiedUrl, setCopiedUrl] = useState(false);

  const [targets, setTargets] = useState<AttachableTargets | null>(null);
  const [attachType, setAttachType] = useState<"post" | "product" | "repo" | "business">("post");
  const [attachId, setAttachId] = useState<string>("");
  const [attaching, setAttaching] = useState(false);

  useEffect(() => {
    aiManagerApi
      .getTargets()
      .then(setTargets)
      .catch(() => {
        // Ignore silent fetch errors until user interacts
      });
  }, []);

  async function handleGenerate(e: React.FormEvent) {
    e.preventDefault();
    if (!prompt.trim() || generating) return;

    setGenerating(true);
    try {
      const result = await aiManagerApi.generatePoster({
        prompt: prompt.trim(),
        title: title.trim() || undefined,
        subtitle: subtitle.trim() || undefined,
        badge: badge.trim() || undefined,
        aspectRatio,
        style,
        theme,
      });
      setPoster(result);
      onPosterCreated();
      toast({
        title: "Poster gerado",
        description: result.bucket
          ? `Guardado em ${result.bucket} (${result.width}×${result.height})`
          : "Renderizado com sucesso.",
      });
    } catch (err) {
      toast({
        title: "Erro ao gerar poster",
        description: err instanceof Error ? err.message : "Erro inesperado.",
        variant: "destructive",
      });
    } finally {
      setGenerating(false);
    }
  }

  async function handleDownloadPng() {
    if (!poster) return;
    try {
      const svgBlob = new Blob([poster.svgMarkup], { type: "image/svg+xml;charset=utf-8" });
      const blobUrl = URL.createObjectURL(svgBlob);
      const img = new Image();
      await new Promise<void>((resolve, reject) => {
        img.onload = () => resolve();
        img.onerror = () => reject(new Error("Falha ao rasterizar poster."));
        img.src = blobUrl;
      });
      const canvas = document.createElement("canvas");
      canvas.width = poster.width;
      canvas.height = poster.height;
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("Canvas indisponível.");
      ctx.drawImage(img, 0, 0, poster.width, poster.height);
      URL.revokeObjectURL(blobUrl);

      const pngBlob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob(resolve, "image/png"),
      );
      if (!pngBlob) throw new Error("Erro ao gerar PNG.");

      const a = document.createElement("a");
      a.href = URL.createObjectURL(pngBlob);
      a.download = `poster-${Date.now()}.png`;
      a.click();
      URL.revokeObjectURL(a.href);
    } catch (err) {
      toast({
        title: "Erro na exportação PNG",
        description: err instanceof Error ? err.message : "Usa o download SVG como alternativa.",
        variant: "destructive",
      });
    }
  }

  function handleDownloadSvg() {
    if (!poster) return;
    const blob = new Blob([poster.svgMarkup], { type: "image/svg+xml;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `poster-${Date.now()}.svg`;
    a.click();
    URL.revokeObjectURL(url);
  }

  async function handleCopyUrl() {
    if (!poster) return;
    await navigator.clipboard.writeText(poster.imageUrl);
    setCopiedUrl(true);
    setTimeout(() => setCopiedUrl(false), 1800);
  }

  async function handleAttachToEntity() {
    if (!poster || !attachId) return;
    setAttaching(true);
    try {
      await aiManagerApi.attachPoster({
        entityType: attachType,
        entityId: attachId,
        imageUrl: poster.imageUrl,
      });
      toast({
        title: "Poster aplicado",
        description: "Imagem atualizada no registo selecionado.",
      });
      onPosterCreated();
    } catch (err) {
      toast({
        title: "Erro ao aplicar poster",
        description: err instanceof Error ? err.message : "Erro inesperado.",
        variant: "destructive",
      });
    } finally {
      setAttaching(false);
    }
  }

  const selectableItems = (() => {
    if (!targets) return [];
    if (attachType === "post") return (targets.posts ?? []).map((p) => ({ id: p.id, label: p.title }));
    if (attachType === "product") return (targets.products ?? []).map((p) => ({ id: p.id, label: p.name }));
    if (attachType === "repo")
      return (targets.repo ?? []).map((r) => ({ id: r.id, label: `[${r.type}] ${r.title}` }));
    return (targets.businesses ?? []).map((b) => ({ id: b.id, label: b.name }));
  })();

  return (
    <div className="grid gap-6 lg:grid-cols-[0.95fr_1.05fr]">
      {/* Left: Poster configuration form */}
      <form
        onSubmit={handleGenerate}
        className="space-y-4 rounded-lg border border-border bg-card p-5"
      >
        <div>
          <h2 className="text-sm font-semibold text-foreground">Estúdio de Posters Editoriais</h2>
          <p className="text-xs text-muted-foreground">
            Cria capas para artigos, cartazes verticais ou imagens quadradas para produtos em SVG/PNG.
          </p>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="poster-prompt">Briefing do poster</Label>
          <Textarea
            id="poster-prompt"
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            placeholder="Ex: Capa minimalista para lançamento de um guia sobre IA prática para negócios em Luanda..."
            className="min-h-[96px]"
            required
          />
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="poster-title">Título (opcional)</Label>
            <Input
              id="poster-title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Deixa vazio para a IA sugerir"
              maxLength={90}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="poster-badge">Etiqueta (opcional)</Label>
            <Input
              id="poster-badge"
              value={badge}
              onChange={(e) => setBadge(e.target.value)}
              placeholder="Ex: ENGENHARIA · 2026"
              maxLength={42}
            />
          </div>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="poster-subtitle">Subtítulo (opcional)</Label>
          <Input
            id="poster-subtitle"
            value={subtitle}
            onChange={(e) => setSubtitle(e.target.value)}
            placeholder="Deixa vazio para geração automática"
            maxLength={150}
          />
        </div>

        <div className="grid gap-3 sm:grid-cols-3">
          <div className="space-y-1.5">
            <Label>Formato</Label>
            <Select
              value={aspectRatio}
              onValueChange={(v) => setAspectRatio(v as PosterAspectRatio)}
            >
              <SelectTrigger className="min-h-[44px]">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="16:9">16:9 Capa</SelectItem>
                <SelectItem value="3:4">3:4 Poster</SelectItem>
                <SelectItem value="1:1">1:1 Produto</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1.5">
            <Label>Estilo</Label>
            <Select value={style} onValueChange={(v) => setStyle(v as PosterStyle)}>
              <SelectTrigger className="min-h-[44px]">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="editorial_mono">Editorial Mono</SelectItem>
                <SelectItem value="studio_product">Estúdio Produto</SelectItem>
                <SelectItem value="tech_isometric">Técnico</SelectItem>
                <SelectItem value="brand_accent">Marca Verde</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1.5">
            <Label>Contraste</Label>
            <Select value={theme} onValueChange={(v) => setTheme(v as PosterTheme)}>
              <SelectTrigger className="min-h-[44px]">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="dark">Escuro</SelectItem>
                <SelectItem value="light">Claro</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>

        <Button type="submit" disabled={generating || !prompt.trim()} className="min-h-[44px] w-full">
          {generating ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <Sparkles className="h-4 w-4" />
          )}
          {generating ? "A gerar composição..." : "Gerar Poster Visual"}
        </Button>
      </form>

      {/* Right: Canvas Preview, Export & Direct Attachment */}
      <div className="flex flex-col space-y-4 rounded-lg border border-border bg-card p-5">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-foreground">Pré-visualização &amp; Exportação</h3>
            <p className="text-xs text-muted-foreground tabular-nums">
              {poster
                ? `${poster.width}×${poster.height}px · ${poster.aspectRatio} · ${poster.bucket ?? "Inline SVG"}`
                : "O poster gerado aparece aqui em alta definição."}
            </p>
          </div>
        </div>

        <div className="flex min-h-[280px] items-center justify-center overflow-hidden rounded-md border border-border bg-muted/20 p-3">
          {poster ? (
            <img
              src={poster.imageUrl}
              alt={poster.spec?.headline ?? "Poster gerado"}
              className="max-h-[420px] w-auto rounded object-contain shadow-sm"
            />
          ) : (
            <div className="flex flex-col items-center gap-2 text-center text-xs text-muted-foreground">
              <ImageIcon className="h-7 w-7 opacity-60" />
              <span>Preenche o briefing à esquerda para gerar um poster.</span>
            </div>
          )}
        </div>

        {poster && (
          <>
            <div className="flex flex-wrap gap-2">
              <Button variant="default" size="sm" onClick={handleDownloadPng} className="min-h-[40px]">
                <Download className="h-4 w-4" /> Exportar PNG
              </Button>
              <Button variant="outline" size="sm" onClick={handleDownloadSvg} className="min-h-[40px]">
                <Download className="h-4 w-4" /> Transferir SVG
              </Button>
              <Button variant="outline" size="sm" onClick={handleCopyUrl} className="min-h-[40px]">
                {copiedUrl ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                {copiedUrl ? "URL copiado" : "Copiar URL"}
              </Button>
            </div>

            {/* Direct attachment to existing entity */}
            <div className="space-y-3 rounded-md border border-border bg-muted/20 p-3.5">
              <p className="text-xs font-medium text-foreground">
                Aplicar diretamente a um conteúdo da plataforma
              </p>
              <div className="grid gap-2 sm:grid-cols-[140px_1fr_auto]">
                <Select
                  value={attachType}
                  onValueChange={(v) => {
                    setAttachType(v as "post" | "product" | "repo" | "business");
                    setAttachId("");
                  }}
                >
                  <SelectTrigger className="min-h-[42px]">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="post">Artigo Blog</SelectItem>
                    <SelectItem value="product">Produto Loja</SelectItem>
                    <SelectItem value="repo">App / Projeto</SelectItem>
                    <SelectItem value="business">Empresa</SelectItem>
                  </SelectContent>
                </Select>

                <Select value={attachId} onValueChange={setAttachId}>
                  <SelectTrigger className="min-h-[42px]">
                    <SelectValue placeholder="Seleciona o registo..." />
                  </SelectTrigger>
                  <SelectContent>
                    {selectableItems.map((item) => (
                      <SelectItem key={item.id} value={item.id}>
                        {item.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>

                <Button
                  type="button"
                  disabled={!attachId || attaching}
                  onClick={handleAttachToEntity}
                  className="min-h-[42px]"
                >
                  {attaching ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Link2 className="h-4 w-4" />
                  )}
                  Aplicar
                </Button>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
