import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Activity,
  Bot,
  Image as ImageIcon,
  KeyRound,
  RefreshCw,
  ShieldAlert,
  Sparkles,
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { aiManagerApi, type AiManagerStatus } from "@/lib/aiManagerApi";
import { CopilotWorkspace } from "@/components/admin/ai/CopilotWorkspace";
import { PosterStudio } from "@/components/admin/ai/PosterStudio";
import { ExternalAgentsPanel } from "@/components/admin/ai/ExternalAgentsPanel";
import { ActionAuditPanel, type SettingsState } from "@/components/admin/ai/ActionAuditPanel";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";

type UsageEvent = { id: string; tokens_used: number; model: string | null; created_at: string };
type Conversation = { id: string; user_id: string; messages: unknown[]; created_at: string };

type WorkspaceTab = "copilot" | "posters" | "agents" | "audit";

export default function AdminAI() {
  const [activeTab, setActiveTab] = useState<WorkspaceTab>("copilot");
  const [status, setStatus] = useState<AiManagerStatus | null>(null);
  const [statusError, setStatusError] = useState<string | null>(null);
  const [settingsRow, setSettingsRow] = useState<SettingsState | null>(null);
  const [usage, setUsage] = useState<UsageEvent[]>([]);
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [loading, setLoading] = useState(true);

  const loadData = useCallback(async () => {
    setLoading(true);
    setStatusError(null);

    const [statusResult, settingsResult, usageResult, conversationsResult] =
      await Promise.allSettled([
        aiManagerApi.getStatus(),
        supabase.from("ai_settings" as never).select("*" as never).limit(1).maybeSingle(),
        supabase
          .from("ai_usage_events" as never)
          .select("id,tokens_used,model,created_at" as never)
          .order("created_at" as never, { ascending: false })
          .limit(100),
        supabase
          .from("ai_conversations" as never)
          .select("id,user_id,messages,created_at" as never)
          .order("created_at" as never, { ascending: false })
          .limit(20),
      ]);

    if (statusResult.status === "fulfilled") {
      setStatus(statusResult.value);
    } else {
      setStatus(null);
      setStatusError(
        statusResult.reason instanceof Error
          ? statusResult.reason.message
          : "Não foi possível ligar ao serviço do Gestor IA.",
      );
    }

    if (settingsResult.status === "fulfilled") {
      const rawSettings = (settingsResult.value.data as unknown as Partial<SettingsState>) ?? null;
      if (rawSettings?.id) {
        setSettingsRow({
          id: rawSettings.id,
          enabled: rawSettings.enabled !== false,
          instructions: rawSettings.instructions ?? "",
          max_context_items: Number(rawSettings.max_context_items ?? 12),
          publishing_mode:
            rawSettings.publishing_mode === "auto_publish" ? "auto_publish" : "draft",
          brand_voice:
            rawSettings.brand_voice ??
            "Direto, em 1.ª pessoa (Samuel Simão), prático e sem rodeios, em português acessível.",
        });
      }
    }

    if (usageResult.status === "fulfilled" && Array.isArray(usageResult.value.data)) {
      setUsage(usageResult.value.data as unknown as UsageEvent[]);
    } else {
      setUsage([]);
    }

    if (
      conversationsResult.status === "fulfilled" &&
      Array.isArray(conversationsResult.value.data)
    ) {
      setConversations(conversationsResult.value.data as unknown as Conversation[]);
    } else {
      setConversations([]);
    }

    setLoading(false);
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const totals = useMemo(
    () => ({
      requests: usage.length,
      tokens: usage.reduce((sum, item) => {
        const value = Number(item?.tokens_used ?? 0);
        return sum + (Number.isFinite(value) ? value : 0);
      }, 0),
      conversations: conversations.length,
    }),
    [usage, conversations],
  );

  const tabs: Array<{ id: WorkspaceTab; label: string; icon: typeof Bot }> = [
    { id: "copilot", label: "Copiloto", icon: Sparkles },
    { id: "posters", label: "Estúdio de Posters", icon: ImageIcon },
    { id: "agents", label: "Agentes & MCP", icon: KeyRound },
    { id: "audit", label: "Auditoria & Definições", icon: Activity },
  ];

  const effectivePublishingMode =
    status?.settings?.publishingMode ?? settingsRow?.publishing_mode ?? "draft";

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold tracking-tight text-foreground">
            <Bot className="h-6 w-6 text-foreground" /> Gestor IA da Plataforma
          </h1>
          <p className="text-sm text-muted-foreground">
            Publica artigos, gera posters visuais, cria apps/produtos e liga agentes externos via MCP.
          </p>
        </div>

        <Button
          variant="outline"
          size="sm"
          onClick={loadData}
          disabled={loading}
          className="min-h-[40px]"
        >
          <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} /> Atualizar
        </Button>
      </div>

      {/* Metrics Strip */}
      <div className="grid grid-cols-2 gap-3 sm:gap-4 sm:grid-cols-4">
        <MetricCard
          title="Modo de publicação"
          value={effectivePublishingMode === "auto_publish" ? "Automático" : "Rascunho padrão"}
          loading={loading}
        />
        <MetricCard title="Pedidos IA" value={String(totals.requests)} loading={loading} />
        <MetricCard
          title="Tokens processados"
          value={totals.tokens.toLocaleString("pt-PT")}
          loading={loading}
        />
        <MetricCard
          title="Conversas registadas"
          value={String(totals.conversations)}
          loading={loading}
        />
      </div>

      {statusError && (
        <div className="flex items-start gap-3 rounded-lg border border-destructive/40 bg-destructive/5 p-4 text-xs text-foreground">
          <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-destructive" />
          <div className="min-w-0 [overflow-wrap:anywhere]">
            <p className="font-semibold">Serviço backend do Gestor IA indisponível</p>
            <p className="mt-1 text-muted-foreground">
              {statusError} Podes continuar a consultar métricas e definições locais, ou clicar em
              &ldquo;Atualizar&rdquo; após confirmar que os endpoints <code>/api/ai-manager/*</code>{" "}
              estão ativos no servidor.
            </p>
          </div>
        </div>
      )}

      {/* Pending SQL migration notice if tables aren't created on Supabase yet */}
      {status?.migrationPending && (
        <div className="flex items-start gap-3 rounded-lg border border-border bg-muted/30 p-4 text-xs text-muted-foreground">
          <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-foreground" />
          <div className="min-w-0 [overflow-wrap:anywhere]">
            <p className="font-semibold text-foreground">
              Migração SQL pendente no Supabase para Tokens MCP e Auditoria
            </p>
            <p className="mt-1">
              O Copiloto e a criação de artigos/produtos/posters já funcionam normalmente. Para
              ativar os tokens externos (<code>ai_agent_keys</code>), o histórico permanente (
              <code>ai_action_logs</code>) e o bucket <code>ai-posters</code>, aplica o ficheiro{" "}
              <code>supabase/migrations/20261128000000_ai_manager_tables.sql</code> no Supabase.
            </p>
          </div>
        </div>
      )}

      {/* Segmented Navigation */}
      <nav
        aria-label="Secções do Gestor IA"
        className="flex overflow-x-auto gap-1.5 rounded-lg border border-border bg-muted/30 p-1.5"
      >
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`flex min-h-[44px] shrink-0 whitespace-nowrap items-center gap-2 rounded-md px-3.5 text-sm font-medium transition-colors ${
                active
                  ? "bg-background text-foreground shadow-sm"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <Icon className="h-4 w-4 shrink-0" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Active Workspace */}
      {activeTab === "copilot" && (
        <CopilotWorkspace
          defaultPublishingMode={effectivePublishingMode}
          geminiConfigured={status?.geminiConfigured ?? true}
          onActionExecuted={loadData}
        />
      )}

      {activeTab === "posters" && <PosterStudio onPosterCreated={loadData} />}

      {activeTab === "agents" && (
        <ExternalAgentsPanel
          serviceRoleConfigured={status?.serviceRoleConfigured ?? false}
        />
      )}

      {activeTab === "audit" && (
        <ActionAuditPanel
          settings={settingsRow}
          migrationPending={status?.migrationPending ?? false}
          onSettingsSaved={loadData}
        />
      )}
    </div>
  );
}

function MetricCard({
  title,
  value,
  loading,
}: {
  title: string;
  value: string;
  loading: boolean;
}) {
  return (
    <div className="rounded-lg border border-border bg-card p-4">
      <p className="text-xs text-muted-foreground">{title}</p>
      {loading ? (
        <Skeleton className="mt-2 h-7 w-24" />
      ) : (
        <p className="mt-2 text-xl font-bold tracking-tight text-foreground tabular-nums">
          {value}
        </p>
      )}
    </div>
  );
}
