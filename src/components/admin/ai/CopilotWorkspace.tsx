import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import {
  ArrowUpRight,
  Bot,
  CheckCircle2,
  EyeOff,
  Loader2,
  Send,
  Sparkles,
  Trash2,
} from "lucide-react";
import {
  aiManagerApi,
  type CopilotTurn,
  type ExecutedActionRecord,
  type PublishingMode,
} from "@/lib/aiManagerApi";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "@/hooks/use-toast";

interface ChatEntry {
  id: string;
  role: "user" | "model";
  text: string;
  actions?: ExecutedActionRecord[];
  tokensUsed?: number;
}

interface CopilotWorkspaceProps {
  defaultPublishingMode: PublishingMode;
  geminiConfigured: boolean;
  onActionExecuted: () => void;
}

const QUICK_PROMPTS = [
  {
    label: "Artigo + Poster",
    prompt:
      "Cria um artigo de blog completo em 1.ª pessoa sobre como estruturar micro-SaaS em Angola com pagamentos locais e internacionais, otimizado para SEO, e gera automaticamente um poster de capa 16:9.",
  },
  {
    label: "Nova App",
    prompt:
      "Cria um novo registo de App no repositório chamado 'Gestor Angola CLI' para automação de faturas e gera uma miniatura 16:9 para a app.",
  },
  {
    label: "Produto Loja",
    prompt:
      "Cria um produto digital na loja por 12.000 AOA chamado 'Pack Templates React & Supabase' com entrega imediata e gera um poster quadrado 1:1 para a vitrine.",
  },
  {
    label: "Resumo Operacional",
    prompt:
      "Consulta o resumo operacional atual da plataforma (artigos, rascunhos, apps, produtos, pagamentos pendentes e contactos por ler) e sugere 3 ações prioritárias para hoje.",
  },
];

const ENTITY_LABELS: Record<ExecutedActionRecord["entityType"], string> = {
  post: "Artigo",
  repo: "Repositório",
  product: "Produto",
  business: "Empresa",
  poster: "Poster",
  operations: "Operações",
};

export function CopilotWorkspace({
  defaultPublishingMode,
  geminiConfigured,
  onActionExecuted,
}: CopilotWorkspaceProps) {
  const [sessionMode, setSessionMode] = useState<PublishingMode>(defaultPublishingMode);
  const [modeTouched, setModeTouched] = useState(false);
  const [promptInput, setPromptInput] = useState("");
  const [running, setRunning] = useState(false);
  const [messages, setMessages] = useState<ChatEntry[]>([]);
  const [inspectorItems, setInspectorItems] = useState<ExecutedActionRecord[]>([]);
  const [togglingId, setTogglingId] = useState<string | null>(null);

  useEffect(() => {
    if (!modeTouched) {
      setSessionMode(defaultPublishingMode);
    }
  }, [defaultPublishingMode, modeTouched]);

  async function submitPrompt(overrideText?: string) {
    const text = (overrideText ?? promptInput).trim();
    if (!text || running) return;

    const userEntry: ChatEntry = {
      id: `user-${Date.now()}`,
      role: "user",
      text,
    };

    const history: CopilotTurn[] = messages.slice(-8).map((m) => ({
      role: m.role,
      text: m.text,
    }));

    setMessages((prev) => [...prev, userEntry]);
    if (!overrideText) setPromptInput("");
    setRunning(true);

    try {
      const response = await aiManagerApi.runCopilot({
        message: text,
        history,
        overridePublishingMode: sessionMode,
      });

      const actions = Array.isArray(response?.actions) ? response.actions : [];
      const modelEntry: ChatEntry = {
        id: `model-${Date.now()}`,
        role: "model",
        text: typeof response?.reply === "string" ? response.reply : "",
        actions,
        tokensUsed: response?.tokensUsed,
      };

      setMessages((prev) => [...prev, modelEntry]);

      if (actions.length > 0) {
        setInspectorItems((prev) => [...actions, ...prev]);
        onActionExecuted();
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Falha ao executar comando.";
      toast({ title: "Erro no Copiloto", description: msg, variant: "destructive" });
      setMessages((prev) => [
        ...prev,
        {
          id: `err-${Date.now()}`,
          role: "model",
          text: `Não foi possível concluir o comando: ${msg}`,
        },
      ]);
    } finally {
      setRunning(false);
    }
  }

  async function togglePublishState(item: ExecutedActionRecord, publish: boolean) {
    if (
      !item.entityId ||
      (item.entityType !== "post" &&
        item.entityType !== "repo" &&
        item.entityType !== "product" &&
        item.entityType !== "business")
    ) {
      return;
    }

    setTogglingId(item.entityId);
    try {
      await aiManagerApi.setEntityPublished({
        entityType: item.entityType,
        entityId: item.entityId,
        publish,
        logId: item.logId,
      });

      setInspectorItems((prev) =>
        prev.map((entry) =>
          entry.entityId === item.entityId
            ? { ...entry, status: publish ? "published" : "draft" }
            : entry,
        ),
      );
      toast({
        title: publish ? "Publicado na plataforma" : "Movido para rascunho",
        description: item.title ?? item.summary,
      });
      onActionExecuted();
    } catch (err) {
      toast({
        title: "Erro ao alterar publicação",
        description: err instanceof Error ? err.message : "Erro inesperado.",
        variant: "destructive",
      });
    } finally {
      setTogglingId(null);
    }
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[1.15fr_0.85fr]">
      {/* Left column: Autonomous Copilot Console */}
      <section className="flex min-w-0 flex-col rounded-lg border border-border bg-card">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-4 py-3">
          <div className="flex min-w-0 items-center gap-2.5">
            <Bot className="h-4 w-4 shrink-0 text-foreground" />
            <div className="min-w-0">
              <h2 className="text-sm font-semibold text-foreground">Copiloto de Gestão</h2>
              <p className="text-xs text-muted-foreground">
                Blog, Apps, Loja, Empresas, Posters e Operações · Gemini 4 Hydrogen
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1 rounded-md border border-border bg-muted/40 p-1">
            <button
              type="button"
              onClick={() => {
                setModeTouched(true);
                setSessionMode("draft");
              }}
              className={`min-h-[36px] rounded px-3 text-xs font-medium transition-colors ${
                sessionMode === "draft"
                  ? "bg-background text-foreground shadow-sm"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              Rascunho por padrão
            </button>
            <button
              type="button"
              onClick={() => {
                setModeTouched(true);
                setSessionMode("auto_publish");
              }}
              className={`min-h-[36px] rounded px-3 text-xs font-medium transition-colors ${
                sessionMode === "auto_publish"
                  ? "bg-background text-foreground shadow-sm"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              Publicar direto
            </button>
          </div>
        </div>

        {/* Quick presets */}
        <div className="flex flex-wrap gap-2 border-b border-border px-4 py-2.5">
          {QUICK_PROMPTS.map((preset) => (
            <button
              key={preset.label}
              type="button"
              disabled={running}
              onClick={() => setPromptInput(preset.prompt)}
              className="min-h-[36px] rounded-md border border-border bg-background px-2.5 py-1 text-xs font-medium text-muted-foreground transition-colors hover:border-foreground/30 hover:text-foreground disabled:opacity-50"
            >
              {preset.label}
            </button>
          ))}
          {messages.length > 0 && (
            <button
              type="button"
              onClick={() => setMessages([])}
              className="ml-auto flex min-h-[36px] items-center gap-1 px-2 text-xs text-muted-foreground hover:text-foreground"
            >
              <Trash2 className="h-3.5 w-3.5" /> Limpar chat
            </button>
          )}
        </div>

        {/* Conversation stream */}
        <div className="flex-1 space-y-4 overflow-y-auto p-4 min-h-[340px] max-h-[520px]">
          {!geminiConfigured && (
            <div className="rounded-md border border-destructive/40 bg-destructive/5 p-3 text-xs text-foreground">
              Variável <code>GEMINI_API_KEY</code> ausente no servidor. Configura-a em{" "}
              <strong>Settings &gt; Secrets</strong> para ativar os comandos autónomos.
            </div>
          )}

          {messages.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center py-10 text-center">
              <Sparkles className="h-6 w-6 text-muted-foreground" />
              <p className="mt-3 text-sm font-medium text-foreground">
                Dá uma instrução à plataforma
              </p>
              <p className="mt-1 max-w-md text-xs text-muted-foreground">
                Pede para escrever e ilustrar um artigo do blog, lançar uma app, adicionar um
                produto à loja, atualizar uma empresa ou consultar métricas operacionais.
              </p>
            </div>
          ) : (
            messages.map((entry) => (
              <div
                key={entry.id}
                className={`min-w-0 rounded-lg border p-3.5 text-sm [overflow-wrap:anywhere] ${
                  entry.role === "user"
                    ? "ml-4 sm:ml-8 border-border bg-muted/40"
                    : "mr-0 sm:mr-4 border-border bg-background"
                }`}
              >
                <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
                  <span className="font-medium text-foreground">
                    {entry.role === "user" ? "Tu" : "Copiloto Samuel Simão"}
                  </span>
                  {typeof entry.tokensUsed === "number" && entry.tokensUsed > 0 && (
                    <span className="tabular-nums">{entry.tokensUsed} tokens</span>
                  )}
                </div>

                <div className="prose prose-sm max-w-none dark:prose-invert text-foreground">
                  <ReactMarkdown remarkPlugins={[remarkGfm]}>{String(entry.text ?? "")}</ReactMarkdown>
                </div>

                {entry.actions && entry.actions.length > 0 && (
                  <div className="mt-3 space-y-1.5 border-t border-border pt-2.5 text-xs text-muted-foreground">
                    {entry.actions.map((act, idx) => (
                      <div key={`${act.entityId ?? act.toolName}-${idx}`} className="flex items-center gap-2">
                        <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-foreground" />
                        <span className="truncate">{act.summary}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ))
          )}

          {running && (
            <div className="flex items-center gap-2 rounded-lg border border-border bg-muted/20 p-3 text-xs text-muted-foreground">
              <Loader2 className="h-3.5 w-3.5 animate-spin" /> A analisar pedido e executar
              ferramentas na plataforma...
            </div>
          )}
        </div>

        {/* Input footer */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            submitPrompt();
          }}
          className="border-t border-border p-3"
        >
          <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
            <Textarea
              value={promptInput}
              onChange={(e) => setPromptInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  submitPrompt();
                }
              }}
              placeholder="Ex: Cria um artigo sobre automação com IA em Angola, gera poster de capa e guarda como rascunho..."
              className="min-h-[82px] flex-1 resize-none"
              maxLength={6000}
            />
            <Button
              type="submit"
              disabled={running || !promptInput.trim()}
              className="min-h-[44px] sm:w-auto"
            >
              {running ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Send className="h-4 w-4" />
              )}
              Executar
            </Button>
          </div>
        </form>
      </section>

      {/* Right column: Action Inspector & Live Preview */}
      <aside className="flex min-w-0 flex-col rounded-lg border border-border bg-card">
        <div className="border-b border-border px-4 py-3">
          <h2 className="text-sm font-semibold text-foreground">
            Inspetor de Ações &amp; Rascunhos
          </h2>
          <p className="text-xs text-muted-foreground">
            Pré-visualiza itens criados nesta sessão e publica com 1 clique.
          </p>
        </div>

        <div className="flex-1 divide-y divide-border overflow-y-auto max-h-[640px]">
          {inspectorItems.length === 0 ? (
            <div className="p-6 text-center text-xs text-muted-foreground">
              Nenhuma mutação executada nesta sessão. As criações de artigos, apps, produtos e
              posters aparecem aqui com pré-visualização e controlo de publicação.
            </div>
          ) : (
            inspectorItems.map((item, idx) => {
              const canTogglePublish =
                Boolean(item.entityId) &&
                (item.entityType === "post" ||
                  item.entityType === "repo" ||
                  item.entityType === "product" ||
                  item.entityType === "business");

              const isPublished = item.status === "published";

              return (
                <div key={`${item.entityId ?? item.toolName}-${idx}`} className="space-y-3 p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-xs text-muted-foreground">
                        {ENTITY_LABELS[item.entityType]} ·{" "}
                        <span
                          className={
                            isPublished ? "font-medium text-foreground" : "text-muted-foreground"
                          }
                        >
                          {item.status === "published"
                            ? "Publicado"
                            : item.status === "draft"
                              ? "Rascunho"
                              : "Executado"}
                        </span>
                      </p>
                      <h3 className="truncate text-sm font-semibold text-foreground">
                        {item.title ?? item.summary}
                      </h3>
                    </div>
                  </div>

                  {item.previewImageUrl && (
                    <div className="overflow-hidden rounded-md border border-border bg-muted/30">
                      <img
                        src={item.previewImageUrl}
                        alt={item.title ?? "Pré-visualização gerada por IA"}
                        className="h-36 w-full object-cover"
                      />
                    </div>
                  )}

                  <p className="text-xs leading-relaxed text-muted-foreground">{item.summary}</p>

                  <div className="flex flex-wrap items-center gap-2">
                    {canTogglePublish && (
                      <Button
                        size="sm"
                        variant={isPublished ? "outline" : "default"}
                        disabled={togglingId === item.entityId}
                        onClick={() => togglePublishState(item, !isPublished)}
                        className="min-h-[38px]"
                      >
                        {togglingId === item.entityId ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : isPublished ? (
                          <EyeOff className="h-3.5 w-3.5" />
                        ) : (
                          <CheckCircle2 className="h-3.5 w-3.5" />
                        )}
                        {isPublished ? "Passar a rascunho" : "Publicar agora"}
                      </Button>
                    )}

                    {item.publicPath && isPublished && (
                      <Button asChild size="sm" variant="ghost" className="min-h-[38px]">
                        <Link to={item.publicPath}>
                          Ver página <ArrowUpRight className="h-3.5 w-3.5" />
                        </Link>
                      </Button>
                    )}

                    {item.adminPath && (
                      <Button asChild size="sm" variant="ghost" className="min-h-[38px]">
                        <Link to={item.adminPath}>Editor</Link>
                      </Button>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </aside>
    </div>
  );
}
