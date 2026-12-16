import { useEffect, useState } from "react";
import { Check, Copy, KeyRound, Loader2, Plus, ShieldAlert, Trash2 } from "lucide-react";
import { aiManagerApi, type AgentTokenRow } from "@/lib/aiManagerApi";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { toast } from "@/hooks/use-toast";

interface ExternalAgentsPanelProps {
  serviceRoleConfigured: boolean;
}

const SCOPE_OPTIONS = [
  { id: "blog:write", label: "Criar & Editar Blog" },
  { id: "posters:write", label: "Gerar Posters Visuais" },
  { id: "repo:write", label: "Apps, Projetos & Ferramentas" },
  { id: "products:write", label: "Produtos & Loja" },
  { id: "businesses:write", label: "Empresas" },
  { id: "operations:read", label: "Ler Resumo Operacional" },
  { id: "publish:write", label: "Alterar Estado de Publicação" },
];

export function ExternalAgentsPanel({ serviceRoleConfigured }: ExternalAgentsPanelProps) {
  const [tokens, setTokens] = useState<AgentTokenRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [migrationPending, setMigrationPending] = useState(false);

  const [name, setName] = useState("");
  const [selectedScopes, setSelectedScopes] = useState<string[]>([
    "blog:write",
    "posters:write",
    "repo:write",
    "products:write",
    "operations:read",
  ]);
  const [canPublishDirectly, setCanPublishDirectly] = useState(false);
  const [creating, setCreating] = useState(false);
  const [newRawSecret, setNewRawSecret] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const origin = typeof window !== "undefined" ? window.location.origin : "https://teu-dominio.com";
  const mcpUrl = `${origin}/api/mcp`;
  const restUrl = `${origin}/api/ai-manager/external/execute`;

  async function loadTokens() {
    setLoading(true);
    try {
      const res = await aiManagerApi.getTokens();
      setTokens(Array.isArray(res?.tokens) ? res.tokens : []);
      setMigrationPending(Boolean(res?.migrationPending));
    } catch (err) {
      toast({
        title: "Erro ao carregar tokens",
        description: err instanceof Error ? err.message : "Erro inesperado.",
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadTokens();
  }, []);

  function toggleScope(scopeId: string) {
    setSelectedScopes((prev) =>
      prev.includes(scopeId) ? prev.filter((s) => s !== scopeId) : [...prev, scopeId],
    );
  }

  async function handleCreateToken(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim() || selectedScopes.length === 0 || creating) return;
    setCreating(true);
    try {
      const res = await aiManagerApi.createToken({
        name: name.trim(),
        scopes: selectedScopes,
        canPublishDirectly,
      });
      setNewRawSecret(res.rawSecret);
      setName("");
      await loadTokens();
      toast({
        title: "Token de agente criado",
        description: "Copia o segredo agora — não será mostrado novamente.",
      });
    } catch (err) {
      toast({
        title: "Erro ao criar token",
        description: err instanceof Error ? err.message : "Erro inesperado.",
        variant: "destructive",
      });
    } finally {
      setCreating(false);
    }
  }

  async function handleRevoke(id: string) {
    try {
      await aiManagerApi.revokeToken(id);
      setTokens((prev) =>
        prev.map((t) => (t.id === id ? { ...t, revoked_at: new Date().toISOString() } : t)),
      );
      toast({ title: "Token revogado" });
    } catch (err) {
      toast({
        title: "Erro ao revogar token",
        description: err instanceof Error ? err.message : "Erro inesperado.",
        variant: "destructive",
      });
    }
  }

  async function copyText(id: string, text: string) {
    await navigator.clipboard.writeText(text);
    setCopiedKey(id);
    setTimeout(() => setCopiedKey(null), 1800);
  }

  const mcpConfigJson = JSON.stringify(
    {
      mcpServers: {
        "samuel-simao-platform": {
          url: mcpUrl,
          headers: {
            Authorization: `Bearer ${newRawSecret ?? "ss_agent_SEU_TOKEN_AQUI"}`,
          },
        },
      },
    },
    null,
    2,
  );

  const restCurlExample = `curl -X POST "${restUrl}" \\
  -H "Authorization: Bearer ${newRawSecret ?? "ss_agent_SEU_TOKEN_AQUI"}" \\
  -H "Content-Type: application/json" \\
  -d '{
    "tool": "create_or_update_post",
    "args": {
      "title": "Novo artigo via API externa",
      "content": "# Introdução\\n\\nTexto em 1.ª pessoa...",
      "generate_cover": true,
      "publish": false
    }
  }'`;

  return (
    <div className="space-y-6">
      {!serviceRoleConfigured && (
        <div className="flex items-start gap-3 rounded-lg border border-border bg-muted/30 p-4 text-xs text-muted-foreground">
          <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-foreground" />
          <div>
            <p className="font-medium text-foreground">
              Configuração opcional necessária para agentes externos (MCP / REST)
            </p>
            <p className="mt-0.5">
              O Copiloto interno já funciona com a tua sessão de administrador. Para autorizar
              agentes externos sem sessão humana via <code>/api/mcp</code>, adiciona{" "}
              <code>SUPABASE_SERVICE_ROLE_KEY</code> em <strong>Settings &gt; Secrets</strong>.
            </p>
          </div>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-[0.95fr_1.05fr]">
        {/* Create Scoped Agent Key */}
        <form
          onSubmit={handleCreateToken}
          className="space-y-4 rounded-lg border border-border bg-card p-5"
        >
          <div>
            <h2 className="text-sm font-semibold text-foreground">
              Novo Token para Agente Externo
            </h2>
            <p className="text-xs text-muted-foreground">
              Gera credenciais com escopo limitado para Claude Desktop, n8n ou scripts externos.
            </p>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="agent-token-name">Nome do agente / cliente</Label>
            <Input
              id="agent-token-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ex: Claude Desktop, Workflow n8n Editorial"
              maxLength={80}
              required
            />
          </div>

          <div className="space-y-2">
            <Label>Permissões (escopos)</Label>
            <div className="grid gap-2 sm:grid-cols-2">
              {SCOPE_OPTIONS.map((scope) => {
                const checked = selectedScopes.includes(scope.id);
                return (
                  <label
                    key={scope.id}
                    className={`flex min-h-[42px] cursor-pointer items-center gap-2.5 rounded-md border px-3 py-2 text-xs transition-colors ${
                      checked
                        ? "border-foreground/40 bg-muted/50 text-foreground"
                        : "border-border text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleScope(scope.id)}
                      className="h-4 w-4 accent-foreground"
                    />
                    <span>{scope.label}</span>
                  </label>
                );
              })}
            </div>
          </div>

          <div className="flex items-center justify-between gap-3 rounded-md border border-border p-3">
            <div>
              <p className="text-xs font-medium text-foreground">
                Permitir publicação direta sem revisão
              </p>
              <p className="text-xs text-muted-foreground">
                Quando desligado, este agente apenas pode guardar rascunhos.
              </p>
            </div>
            <Switch
              checked={canPublishDirectly}
              onCheckedChange={setCanPublishDirectly}
            />
          </div>

          <Button
            type="submit"
            disabled={creating || !name.trim() || selectedScopes.length === 0 || migrationPending}
            className="min-h-[44px] w-full"
          >
            {creating ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
            Gerar Token de Agente
          </Button>

          {newRawSecret && (
            <div className="space-y-2 rounded-md border border-foreground/30 bg-muted/40 p-3.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-foreground">
                  Token gerado (visível apenas uma vez)
                </span>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => copyText("raw-secret", newRawSecret)}
                >
                  {copiedKey === "raw-secret" ? (
                    <Check className="h-3.5 w-3.5" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                  Copiar
                </Button>
              </div>
              <code className="block break-all rounded bg-background p-2 font-mono text-xs text-foreground">
                {newRawSecret}
              </code>
            </div>
          )}
        </form>

        {/* Endpoint Snippets (MCP + REST) */}
        <div className="space-y-4 rounded-lg border border-border bg-card p-5">
          <div>
            <h2 className="text-sm font-semibold text-foreground">
              Integração MCP &amp; API REST Externa
            </h2>
            <p className="text-xs text-muted-foreground">
              Endpoint JSON-RPC 2.0 para clientes MCP compatíveis e endpoint REST direto.
            </p>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-foreground">
                Configuração MCP (HTTP / JSON-RPC)
              </span>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={() => copyText("mcp-json", mcpConfigJson)}
              >
                {copiedKey === "mcp-json" ? (
                  <Check className="h-3.5 w-3.5" />
                ) : (
                  <Copy className="h-3.5 w-3.5" />
                )}
                Copiar JSON
              </Button>
            </div>
            <pre className="overflow-x-auto rounded-md border border-border bg-muted/30 p-3 font-mono text-[11px] leading-relaxed text-foreground">
              {mcpConfigJson}
            </pre>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-foreground">
                Exemplo REST (n8n / Automação / Scripts)
              </span>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={() => copyText("rest-curl", restCurlExample)}
              >
                {copiedKey === "rest-curl" ? (
                  <Check className="h-3.5 w-3.5" />
                ) : (
                  <Copy className="h-3.5 w-3.5" />
                )}
                Copiar cURL
              </Button>
            </div>
            <pre className="overflow-x-auto rounded-md border border-border bg-muted/30 p-3 font-mono text-[11px] leading-relaxed text-foreground">
              {restCurlExample}
            </pre>
          </div>
        </div>
      </div>

      {/* Existing Tokens Table */}
      <div className="rounded-lg border border-border bg-card">
        <div className="border-b border-border px-4 py-3">
          <h3 className="text-sm font-semibold text-foreground">Tokens Emitidos</h3>
          <p className="text-xs text-muted-foreground">
            Apenas o prefixo e o hash SHA-256 são armazenados na base de dados.
          </p>
        </div>

        {loading ? (
          <div className="p-6 text-xs text-muted-foreground">A carregar tokens...</div>
        ) : tokens.length === 0 ? (
          <div className="p-6 text-center text-xs text-muted-foreground">
            Sem tokens externos emitidos ainda.
          </div>
        ) : (
          <div className="divide-y divide-border">
            {tokens.map((tok) => {
              const isRevoked = Boolean(tok.revoked_at);
              return (
                <div
                  key={tok.id}
                  className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-sm"
                >
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex items-center gap-2">
                      <KeyRound className="h-3.5 w-3.5 text-muted-foreground" />
                      <span className="font-medium text-foreground">{tok.name}</span>
                      <span className="text-xs text-muted-foreground tabular-nums">
                        · {tok.token_prefix}… ·{" "}
                        {isRevoked
                          ? "Revogado"
                          : tok.can_publish_directly
                            ? "Publicação direta"
                            : "Apenas rascunho"}
                      </span>
                    </div>
                    <p className="text-xs text-muted-foreground tabular-nums">
                      Escopos: {Array.isArray(tok.scopes) ? tok.scopes.join(", ") : "—"} · Último uso:{" "}
                      {tok.last_used_at
                        ? new Date(tok.last_used_at).toLocaleString("pt-PT")
                        : "Nunca"}
                    </p>
                  </div>

                  {!isRevoked && (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => handleRevoke(tok.id)}
                      className="min-h-[38px]"
                    >
                      <Trash2 className="h-3.5 w-3.5" /> Revogar
                    </Button>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
