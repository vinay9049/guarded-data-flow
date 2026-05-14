import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { format, formatDistanceToNow } from "date-fns";
import {
  Upload, FileSignature, Inbox, ScrollText, ShieldCheck, AlertTriangle, ShieldAlert, Activity, Download, Filter,
} from "lucide-react";
import { useAuth } from "@/hooks/use-auth";
import { supabase } from "@/integrations/supabase/client";
import { PageHeader } from "@/components/DashboardShell";
import { AIEngineCard } from "@/components/AIEngineCard";
import { Button } from "@/components/ui/button";
import { generateAIReportPdf } from "@/lib/aiReport";
import { toast } from "sonner";

export const Route = createFileRoute("/dashboard/")({
  component: Overview,
});

function StatCard({ icon: Icon, label, value, tone = "default", to }: { icon: typeof Upload; label: string; value: string | number; tone?: "default" | "success" | "warn" | "danger"; to?: string }) {
  const tones: Record<string, string> = {
    default: "text-primary bg-primary/10",
    success: "text-success bg-success/10",
    warn: "text-warning bg-warning/10",
    danger: "text-destructive bg-destructive/10",
  };
  const inner = (
    <>
      <div className={`mb-3 inline-flex h-10 w-10 items-center justify-center rounded-lg ${tones[tone]}`}>
        <Icon className="h-5 w-5" />
      </div>
      <div className="text-3xl font-bold">{value}</div>
      <div className="mt-1 text-xs uppercase tracking-wider text-muted-foreground">{label}</div>
    </>
  );
  const cls = "block rounded-xl border border-border bg-gradient-card p-5 shadow-card transition hover:border-primary/40 hover:shadow-glow";
  return to ? <Link to={to} className={cls}>{inner}</Link> : <div className={cls}>{inner}</div>;
}

type TimelineRow = {
  id: string;
  user_email: string | null;
  asset_id: string | null;
  risk_score: number | null;
  decision: string | null;
  created_at: string;
};

function Overview() {
  const { user, role } = useAuth();
  const [displayName, setDisplayName] = useState<string>("");
  const [stats, setStats] = useState({ assets: 0, contracts: 0, received: 0, alerts: 0, totalAccess: 0, restricted: 0, avgRisk: 0 });

  useEffect(() => {
    if (!user) { setDisplayName(""); return; }
    const meta = (user.user_metadata?.full_name as string | undefined)?.trim();
    if (meta) { setDisplayName(meta); return; }
    supabase.from("profiles").select("full_name").eq("id", user.id).maybeSingle()
      .then(({ data }) => setDisplayName((data?.full_name ?? "").trim()));
  }, [user]);
  const [highRiskUsers, setHighRiskUsers] = useState<Array<{ email: string; count: number; avg: number }>>([]);
  const [timeline, setTimeline] = useState<TimelineRow[]>([]);
  const [assetTitles, setAssetTitles] = useState<Map<string, string>>(new Map());
  const [highRiskOnly, setHighRiskOnly] = useState(false);
  const [downloading, setDownloading] = useState(false);

  useEffect(() => {
    if (!user) return;
    (async () => {
      const [assets, contracts, received, alerts] = await Promise.all([
        supabase.from("data_assets").select("id", { count: "exact", head: true }).eq("provider_id", user.id),
        supabase.from("contracts").select("id", { count: "exact", head: true }).eq("provider_id", user.id),
        supabase.from("contracts").select("id", { count: "exact", head: true }).eq("consumer_id", user.id).eq("revoked", false).gt("expiry_date", new Date().toISOString()),
        supabase.from("audit_logs").select("id", { count: "exact", head: true }).eq("status", "denied"),
      ]);

      let totalAccess = 0, restricted = 0, avgRisk = 0;
      if (role === "admin") {
        const { data: accessLogs } = await supabase
          .from("audit_logs")
          .select("id, user_email, asset_id, risk_score, decision, created_at")
          .eq("event_type", "access_attempt")
          .order("created_at", { ascending: false })
          .limit(500);
        const logs = (accessLogs ?? []) as TimelineRow[];
        totalAccess = logs.length;
        restricted = logs.filter(l => l.decision === "restricted").length;
        const scored = logs.filter(l => typeof l.risk_score === "number");
        avgRisk = scored.length ? Math.round(scored.reduce((s, l) => s + (l.risk_score ?? 0), 0) / scored.length) : 0;

        const grouped = new Map<string, { count: number; total: number }>();
        scored.forEach(l => {
          const key = l.user_email ?? "unknown";
          const v = grouped.get(key) ?? { count: 0, total: 0 };
          v.count += 1;
          v.total += l.risk_score ?? 0;
          grouped.set(key, v);
        });
        const top = Array.from(grouped.entries())
          .map(([email, v]) => ({ email, count: v.count, avg: Math.round(v.total / v.count) }))
          .sort((a, b) => b.avg - a.avg)
          .slice(0, 5);
        setHighRiskUsers(top);
        setTimeline(logs.slice(0, 30));

        const assetIds = Array.from(new Set(logs.map(l => l.asset_id).filter(Boolean))) as string[];
        if (assetIds.length) {
          const { data: assetData } = await supabase.from("data_assets").select("id, title").in("id", assetIds);
          setAssetTitles(new Map((assetData ?? []).map(a => [a.id, a.title])));
        }
      }

      setStats({
        assets: assets.count ?? 0,
        contracts: contracts.count ?? 0,
        received: received.count ?? 0,
        alerts: alerts.count ?? 0,
        totalAccess,
        restricted,
        avgRisk,
      });
    })();
  }, [user, role]);

  const visibleTimeline = useMemo(
    () => (highRiskOnly ? timeline.filter(t => (t.risk_score ?? 0) >= 60) : timeline),
    [timeline, highRiskOnly],
  );

  const downloadReport = async () => {
    setDownloading(true);
    try {
      await generateAIReportPdf();
      toast.success("AI report downloaded");
    } catch (e: any) {
      toast.error(e?.message ?? "Failed to generate report");
    } finally {
      setDownloading(false);
    }
  };

  return (
    <div>
      <PageHeader
        title={`Welcome back${displayName ? `, ${displayName}` : (user?.email ? `, ${user.email.split("@")[0]}` : "")}`}
        subtitle="Your secure data sharing workspace"
        actions={role === "admin" ? (
          <Button onClick={downloadReport} disabled={downloading} className="bg-gradient-primary text-primary-foreground">
            <Download className="mr-1 h-4 w-4" />
            {downloading ? "Generating…" : "Download AI Report"}
          </Button>
        ) : undefined}
      />

      <div className="mb-6 rounded-xl border border-primary/30 bg-primary/5 p-4 text-sm">
        <div className="flex items-center gap-2 font-semibold text-primary">
          <ShieldCheck className="h-4 w-4" /> You're signed in as {role?.toUpperCase()}
        </div>
        <div className="mt-1 text-muted-foreground">
          {role === "provider" && "Upload data assets and create contracts with specific consumers and expiry dates."}
          {role === "consumer" && "Access data assets shared with you under valid, non-expired contracts."}
          {role === "admin" && "Review platform-wide activity and investigate denied access attempts in the audit log."}
        </div>
      </div>

      {/* AI Engine card — visible to everyone signed in */}
      <div className="mb-6">
        <AIEngineCard />
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {role === "provider" && (
          <>
            <StatCard icon={Upload} label="Data Assets" value={stats.assets} to="/dashboard/assets" />
            <StatCard icon={FileSignature} label="Contracts Issued" value={stats.contracts} to="/dashboard/contracts" />
          </>
        )}
        {role === "consumer" && (
          <StatCard icon={Inbox} label="Active Contracts" value={stats.received} tone="success" to="/dashboard/received" />
        )}
        {role === "admin" && (
          <>
            <StatCard icon={Activity} label="Access requests" value={stats.totalAccess} />
            <StatCard icon={ShieldAlert} label="Denied" value={stats.alerts} tone="danger" />
            <StatCard icon={AlertTriangle} label="Restricted" value={stats.restricted} tone="warn" />
            <StatCard icon={ShieldCheck} label="Avg risk score" value={stats.avgRisk} tone={stats.avgRisk >= 60 ? "danger" : stats.avgRisk >= 30 ? "warn" : "success"} />
          </>
        )}
      </div>

      {role === "admin" && (
        <>
          <div className="mt-8 rounded-xl border border-border bg-card p-5 shadow-card">
            <div className="mb-4 flex items-center justify-between">
              <div>
                <div className="font-semibold">High-risk users</div>
                <div className="text-xs text-muted-foreground">Top 5 by average AI risk score over the last 500 access requests</div>
              </div>
              <Link to="/dashboard/audit" className="text-xs text-primary hover:underline">View audit log →</Link>
            </div>
            {highRiskUsers.length === 0 ? (
              <div className="py-6 text-center text-sm text-muted-foreground">No risk data yet.</div>
            ) : (
              <div className="space-y-3">
                {highRiskUsers.map(u => (
                  <div key={u.email} className="flex items-center gap-3">
                    <div className="w-48 truncate text-sm">{u.email}</div>
                    <div className="flex-1 h-2 rounded-full bg-muted overflow-hidden">
                      <div
                        className={`h-full ${u.avg >= 60 ? "bg-destructive" : u.avg >= 30 ? "bg-warning" : "bg-success"}`}
                        style={{ width: `${u.avg}%` }}
                      />
                    </div>
                    <div className="w-24 text-right font-mono text-xs text-muted-foreground">
                      {u.avg}/100 · {u.count}x
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* AI Activity Timeline */}
          <div className="mt-8 rounded-xl border border-border bg-card p-5 shadow-card">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="font-semibold">AI Activity Timeline</div>
                <div className="text-xs text-muted-foreground">Most recent access requests evaluated by the AI engine</div>
              </div>
              <Button variant={highRiskOnly ? "default" : "outline"} size="sm" onClick={() => setHighRiskOnly(v => !v)}>
                <Filter className="mr-1 h-3 w-3" /> {highRiskOnly ? "Showing high-risk" : "High-risk only"}
              </Button>
            </div>

            {visibleTimeline.length === 0 ? (
              <div className="py-6 text-center text-sm text-muted-foreground">
                {highRiskOnly ? "No high-risk events." : "No AI evaluations yet."}
              </div>
            ) : (
              <ol className="relative space-y-4 border-l border-border pl-5">
                {visibleTimeline.map((t) => {
                  const tone =
                    t.decision === "denied" ? "bg-destructive" :
                    t.decision === "restricted" ? "bg-warning" : "bg-success";
                  const text =
                    t.decision === "denied" ? "text-destructive" :
                    t.decision === "restricted" ? "text-warning" : "text-success";
                  const title = t.asset_id ? assetTitles.get(t.asset_id) ?? "—" : "—";
                  return (
                    <li key={t.id} className="relative">
                      <span className={`absolute -left-[27px] mt-1.5 h-3 w-3 rounded-full ${tone} ring-4 ring-background`} />
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="text-sm">
                          <span className="font-medium">{t.user_email ?? "unknown"}</span>
                          <span className="text-muted-foreground"> accessed </span>
                          <span className="font-medium">{title}</span>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className={`rounded-full border px-2 py-0.5 text-[10px] font-mono ${text}`}>
                            risk {t.risk_score ?? "?"}
                          </span>
                          <span className={`rounded-full px-2 py-0.5 text-[10px] uppercase tracking-wider ${text}`}>
                            {t.decision ?? "n/a"}
                          </span>
                        </div>
                      </div>
                      <div className="mt-1 text-xs text-muted-foreground">
                        {format(new Date(t.created_at), "MMM d, HH:mm:ss")} · {formatDistanceToNow(new Date(t.created_at), { addSuffix: true })}
                      </div>
                    </li>
                  );
                })}
              </ol>
            )}
          </div>
        </>
      )}

      <div className="mt-10 grid gap-4 md:grid-cols-3">
        {role === "provider" && (
          <>
            <QuickLink to="/dashboard/assets" icon={Upload} label="Upload an asset" text="Add a file or text payload" />
            <QuickLink to="/dashboard/contracts" icon={FileSignature} label="Issue a contract" text="Grant a consumer time-bound access" />
          </>
        )}
        {role === "consumer" && (
          <QuickLink to="/dashboard/received" icon={Inbox} label="View shared data" text="Access assets you have contracts for" />
        )}
        {role === "admin" && (
          <QuickLink to="/dashboard/audit" icon={ScrollText} label="Open audit log" text="Every event, timestamped" />
        )}
      </div>
    </div>
  );
}

function QuickLink({ to, icon: Icon, label, text }: { to: string; icon: typeof Upload; label: string; text: string }) {
  return (
    <Link
      to={to}
      className="group rounded-xl border border-border bg-card p-5 transition-all hover:border-primary/40 hover:shadow-glow"
    >
      <div className="mb-3 inline-flex h-10 w-10 items-center justify-center rounded-lg bg-primary/10 text-primary">
        <Icon className="h-5 w-5" />
      </div>
      <div className="font-semibold">{label}</div>
      <div className="mt-1 text-sm text-muted-foreground">{text}</div>
    </Link>
  );
}
