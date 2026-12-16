import { useEffect, useState } from "react";
import { Save, ToggleLeft } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { aiManagerApi, type ActionLogRow, type PublishingMode } from "@/lib/aiManagerApi";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { toast } from "@/hooks/use-toast";

export interface SettingsState {
  id: string;
  enabled: boolean;
  instructions: string;
  max_context_items: number;
  publishing_mode: PublishingMode;
  brand_voice: string;
}

interface ActionAuditPanelProps {
  settings: SettingsState | null;
  migrationPending: boolean;
  onSettingsSaved: () => void;
}

export function ActionAuditPanel({
  settings: initialSettings,
  migrationPending,
  onSettingsSaved,
}: ActionAuditPanelProps) {
  const [logs, setLogs] = useState<ActionLogRow[]>([]);
  const [loadingLogs, setLoadingLogs] = useState(true);
  const [actorFilter, setActorFilter] = useState<"all" | "copilot" | "mcp" | "rest_api">("all");
  const [form, setForm] = useState<SettingsState | null>(initialSettings);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setForm(initialSettings);
  }, [initialSettings]);

  useEffect(() => {
    setLoadingLogs(true);
    aiManagerApi
      .getLogs(50)
      .then((res) => setLogs(Array.isArray(res?.logs) ? res.logs : []))
      .catch(() => {
        setLogs([]);
      })
      .finally(() => setLoadingLogs(false));
  }, []);

  async function saveSettings(e: React.FormEvent) {
    e.preventDefault();
    if (!form) return;
    setSaving(true);

    const basePayload = {
      enabled: form.enabled,
      instructions: form.instructions,
      max_context_items: form.max_context_items,
    };

    const fullPayload = {
      ...basePayload,
      publishing_mode: form.publishing_mode,
      brand_voice: form.brand_voice,
    };

    const { error } = await supabase
      .from("ai_settings" as never)
      .update((migrationPending ? basePayload : fullPayload) as never)
      .eq("id" as never, form.id as never);

    setSaving(false);
    if (error) {
      toast({ title: "Erro ao guardar", description: error.message, variant: "destructive" });
    } else {
      toast({ title: "Definições guardadas" });
      onSettingsSaved();
    }
  }

  const filteredLogs = (Array.isArray(logs) ? logs : []).filter((log) =>
    actorFilter === "all" ? true : log.actor_type === actorFilter,
  );

  return (
    <div className="grid gap-6 lg:grid-cols-[0.95fr_1.05fr]">
      {/* Settings Form */}
      <form
        onSubmit={saveSettings}
        className="space-y-4 rounded-lg border border-border bg-card p-5"
      >
        <div>
          <h2 className="text-sm font-semibold text-foreground">Política &amp; Identidade da IA</h2>
          <p className="text-xs text-muted-foreground">
            Controla o estado global, tom de marca e comportamento padrão de publicação.
          </p>
        </div>

        {!form ? (
          <p className="text-xs text-muted-foreground">A carregar definições...</p>
        ) : (
          <>
            <div className="flex items-center justify-between rounded-md border border-border p-3">
              <div>
                <Label className="flex items-center gap-2 text-xs font-medium">
                  <ToggleLeft className="h-4 w-4" /> Assistente ativo na plataforma
                </Label>
                <p className="text-xs text-muted-foreground">
                  Quando desligado, o Copiloto e o assistente público recusam novos pedidos.
                </p>
              </div>
              <Switch
                checked={form.enabled}
                onCheckedChange={(enabled) => setForm({ ...form, enabled })}
              />
            </div>

            <div className="space-y-1.5">
              <Label>Modo padrão de publicação</Label>
              <Select
                value={form.publishing_mode}
                onValueChange={(v) => setForm({ ...form, publishing_mode: v as PublishingMode })}
              >
                <SelectTrigger className="min-h-[44px]">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="draft">Rascunho por padrão (recomendado)</SelectItem>
                  <SelectItem value="auto_publish">Publicação automática quando solicitado</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="brand-voice">Voz e estilo editorial</Label>
              <Textarea
                id="brand-voice"
                value={form.brand_voice}
                onChange={(e) => setForm({ ...form, brand_voice: e.target.value })}
                className="min-h-[76px]"
                maxLength={1000}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="sys-instructions">Instruções do sistema</Label>
              <Textarea
                id="sys-instructions"
                value={form.instructions}
                onChange={(e) => setForm({ ...form, instructions: e.target.value })}
                className="min-h-[120px]"
                maxLength={3000}
              />
            </div>

            <Button type="submit" disabled={saving} className="min-h-[44px]">
              <Save className="h-4 w-4" /> Guardar definições
            </Button>
          </>
        )}
      </form>

      {/* Action Audit Ledger */}
      <div className="flex flex-col rounded-lg border border-border bg-card">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-3">
          <div>
            <h2 className="text-sm font-semibold text-foreground">Registo de Ações da IA</h2>
            <p className="text-xs text-muted-foreground">
              Auditoria de comandos do Copiloto, clientes MCP e REST API.
            </p>
          </div>
          <Select
            value={actorFilter}
            onValueChange={(v) =>
              setActorFilter(v as "all" | "copilot" | "mcp" | "rest_api")
            }
          >
            <SelectTrigger className="h-9 w-[140px]">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Todos</SelectItem>
              <SelectItem value="copilot">Copiloto</SelectItem>
              <SelectItem value="mcp">MCP</SelectItem>
              <SelectItem value="rest_api">REST API</SelectItem>
            </SelectContent>
          </Select>
        </div>

        <div className="flex-1 divide-y divide-border overflow-y-auto max-h-[540px]">
          {loadingLogs ? (
            <div className="p-6 text-xs text-muted-foreground">A carregar auditoria...</div>
          ) : filteredLogs.length === 0 ? (
            <div className="p-6 text-center text-xs text-muted-foreground">
              Sem ações registadas ainda.
            </div>
          ) : (
            filteredLogs.map((log) => (
              <div key={log.id} className="space-y-1 px-4 py-3 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-medium text-foreground">{log.tool_name}</span>
                  <span className="text-muted-foreground tabular-nums">
                    {log.actor_type} · {log.status} ·{" "}
                    {new Date(log.created_at).toLocaleString("pt-PT")}
                  </span>
                </div>
                <p className="text-muted-foreground">{log.summary ?? "Executado"}</p>
                <p className="text-[11px] text-muted-foreground/80">{log.actor_label}</p>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
