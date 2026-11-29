import { useEffect, useState } from "react";
import { ShoppingBag, FileText, Award, Activity } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { StatCard } from "@/components/dashboard/StatCard";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

interface RecentPurchaseRow {
  id: string;
  amount: number | string;
  status: string;
  created_at: string;
  products?: { name?: string | null } | null;
}

export default function Dashboard() {
  const { user, profile } = useAuth();
  const [stats, setStats] = useState({ purchases: 0, content: 0, certificates: 0 });
  const [loading, setLoading] = useState(true);
  const [recentPurchases, setRecentPurchases] = useState<RecentPurchaseRow[]>([]);

  useEffect(() => {
    if (!user) return;

    async function load() {
      const [purchasesRes, contentRes, certsRes, recentRes] = await Promise.all([
        supabase.from("purchases").select("id", { count: "exact", head: true }).eq("user_id", user!.id),
        supabase.from("user_content_access").select("id", { count: "exact", head: true }).eq("user_id", user!.id),
        supabase.from("certificates").select("id", { count: "exact", head: true }).eq("user_id", user!.id),
        supabase.from("purchases").select("id, amount, status, created_at, products(name)").eq("user_id", user!.id).order("created_at", { ascending: false }).limit(5),
      ]);

      setStats({
        purchases: purchasesRes.count ?? 0,
        content: contentRes.count ?? 0,
        certificates: certsRes.count ?? 0,
      });
      setRecentPurchases(recentRes.data ?? []);
      setLoading(false);
    }

    load();
  }, [user]);

  const displayName = profile?.display_name || user?.email?.split("@")[0] || "Utilizador";

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl sm:text-3xl font-bold text-foreground">
          Olá, {displayName}
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">Bem-vindo ao teu painel de controlo.</p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <StatCard title="Compras" value={stats.purchases} icon={ShoppingBag} loading={loading} description="Total de compras realizadas" />
        <StatCard title="Conteúdo" value={stats.content} icon={FileText} loading={loading} description="Conteúdos disponíveis" />
        <StatCard title="Certificados" value={stats.certificates} icon={Award} loading={loading} description="Certificados obtidos" />
      </div>

      <Card className="rounded-2xl border-border/70">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 font-display text-lg">
            <Activity className="h-5 w-5" />
            Atividade Recente
          </CardTitle>
        </CardHeader>
        <CardContent>
          {loading ? (
            <p className="text-sm text-muted-foreground">A carregar...</p>
          ) : recentPurchases.length === 0 ? (
            <p className="text-sm text-muted-foreground">Sem atividade recente.</p>
          ) : (
            <div className="divide-y divide-border/60">
              {recentPurchases.map((p) => (
                <div key={p.id} className="flex items-center justify-between gap-4 py-3 first:pt-0 last:pb-0">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-foreground">{p.products?.name ?? "Produto"}</p>
                    <p className="text-xs text-muted-foreground tabular-nums">
                      {new Date(p.created_at).toLocaleDateString("pt-PT")}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2.5">
                    <span className="text-sm font-semibold text-foreground tabular-nums">€{Number(p.amount).toFixed(2)}</span>
                    <span className="text-xs font-medium text-muted-foreground">
                      {p.status === "completed" ? "Concluída" : p.status === "pending" ? "Pendente" : "Reembolsada"}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
