import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { format } from "date-fns";
import { CheckCircle2, XCircle, Filter, Loader2, ScrollText, Sparkles } from "lucide-react";
import { useAuth } from "@/hooks/use-auth";
import { supabase } from "@/integrations/supabase/client";
import { useAIAssistant } from "@/hooks/use-ai-assistant";
import { PageHeader } from "@/components/DashboardShell";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

export const Route = createFileRoute("/dashboard/audit")({
  component: AuditPage,
});

type Log = {
  id: string;
  user_email: string | null;
  event_type: string;
  status: string;
  details: string | null;
  created_at: string;
  risk_score: number | null;
  decision: string | null;
  reasons: string[] | null;
};

const EVENT_LABEL: Record<string, string> = {
  login: "Login",
  logout: "Logout",
  signup: "Signup",
  upload: "Asset upload",
  contract_created: "Contract issued",
  contract_revoked: "Contract revoked",
  access_attempt: "Data access",
  download: "File download",
};

function AuditPage() {
  const { role } = useAuth();
  const { askAI } = useAIAssistant();
  const [logs, setLogs] = useState<Log[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState<"all" | "success" | "denied">("all");
  const [eventFilter, setEventFilter] = useState<string>("all");
  const [riskFilter, setRiskFilter] = useState<"all" | "low" | "medium" | "high">("all");
  const [decisionFilter, setDecisionFilter] = useState<"all" | "allowed" | "restricted" | "denied">("all");

  useEffect(() => {
    (async () => {
      setLoading(true);
      let q = supabase.from("audit_logs").select("*").order("created_at", { ascending: false }).limit(500);
      if (statusFilter !== "all") q = q.eq("status", statusFilter);
      if (eventFilter !== "all") q = q.eq("event_type", eventFilter);
      if (decisionFilter !== "all") q = q.eq("decision", decisionFilter);
      if (riskFilter === "low") q = q.lt("risk_score", 30);
      else if (riskFilter === "medium") q = q.gte("risk_score", 30).lte("risk_score", 60);
      else if (riskFilter === "high") q = q.gt("risk_score", 60);
      const { data } = await q;
      setLogs(data ?? []);
      setLoading(false);
    })();
  }, [statusFilter, eventFilter, riskFilter, decisionFilter]);

  if (role !== "admin") {
    return (
      <div className="rounded-xl border border-border bg-card p-8 text-center">
        <ScrollText className="mx-auto mb-3 h-10 w-10 text-muted-foreground" />
        <div className="font-semibold">Admins only</div>
        <p className="mt-1 text-sm text-muted-foreground">
          The audit log is visible to platform administrators.
        </p>
      </div>
    );
  }

  const denied = logs.filter(l => l.status === "denied").length;

  return (
    <div>
      <PageHeader
        title="Audit log"
        subtitle="Every login, upload, and access attempt — recorded permanently"
        actions={
          <div className="flex flex-wrap gap-2">
            <Select value={eventFilter} onValueChange={setEventFilter}>
              <SelectTrigger className="w-40"><Filter className="mr-1 h-3 w-3" /><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All events</SelectItem>
                {Object.entries(EVENT_LABEL).map(([k, v]) => <SelectItem key={k} value={k}>{v}</SelectItem>)}
              </SelectContent>
            </Select>
            <Select value={statusFilter} onValueChange={(v) => setStatusFilter(v as any)}>
              <SelectTrigger className="w-32"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All status</SelectItem>
                <SelectItem value="success">Success</SelectItem>
                <SelectItem value="denied">Denied</SelectItem>
              </SelectContent>
            </Select>
            <Select value={riskFilter} onValueChange={(v) => setRiskFilter(v as any)}>
              <SelectTrigger className="w-36"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All risk levels</SelectItem>
                <SelectItem value="low">Low (&lt;30)</SelectItem>
                <SelectItem value="medium">Medium (30–60)</SelectItem>
                <SelectItem value="high">High (&gt;60)</SelectItem>
              </SelectContent>
            </Select>
            <Select value={decisionFilter} onValueChange={(v) => setDecisionFilter(v as any)}>
              <SelectTrigger className="w-36"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All decisions</SelectItem>
                <SelectItem value="allowed">Allowed</SelectItem>
                <SelectItem value="restricted">Restricted</SelectItem>
                <SelectItem value="denied">Denied</SelectItem>
              </SelectContent>
            </Select>
          </div>
        }
      />

      <div className="mb-4 grid gap-3 sm:grid-cols-3">
        <div className="rounded-xl border border-border bg-card p-4">
          <div className="text-xs uppercase text-muted-foreground">Total events</div>
          <div className="mt-1 text-2xl font-bold">{logs.length}</div>
        </div>
        <div className="rounded-xl border border-success/30 bg-success/5 p-4">
          <div className="text-xs uppercase text-success">Success</div>
          <div className="mt-1 text-2xl font-bold text-success">{logs.length - denied}</div>
        </div>
        <div className="rounded-xl border border-destructive/30 bg-destructive/5 p-4">
          <div className="text-xs uppercase text-destructive">Denied</div>
          <div className="mt-1 text-2xl font-bold text-destructive">{denied}</div>
        </div>
      </div>

      {loading ? (
        <div className="flex justify-center py-20"><Loader2 className="h-6 w-6 animate-spin text-primary" /></div>
      ) : (
        <div className="overflow-hidden rounded-xl border border-border bg-card shadow-card">
          <table className="w-full text-sm">
            <thead className="bg-muted/40 text-xs uppercase tracking-wider text-muted-foreground">
              <tr>
                <th className="px-4 py-3 text-left">Timestamp</th>
                <th className="px-4 py-3 text-left">User</th>
                <th className="px-4 py-3 text-left">Event</th>
                <th className="px-4 py-3 text-left">Status</th>
                <th className="px-4 py-3 text-left">Risk</th>
                <th className="px-4 py-3 text-left">Decision</th>
                <th className="px-4 py-3 text-left">Details</th>
                <th className="px-4 py-3 text-left"></th>
              </tr>
            </thead>
            <tbody>
              {logs.map(l => (
                <tr key={l.id} className="border-t border-border hover:bg-muted/20 align-top">
                  <td className="px-4 py-3 font-mono text-xs text-muted-foreground">{format(new Date(l.created_at), "MMM d, HH:mm:ss")}</td>
                  <td className="px-4 py-3">{l.user_email ?? <span className="text-muted-foreground">—</span>}</td>
                  <td className="px-4 py-3">{EVENT_LABEL[l.event_type] ?? l.event_type}</td>
                  <td className="px-4 py-3">
                    {l.status === "success" ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-success/10 px-2 py-0.5 text-xs font-semibold text-success">
                        <CheckCircle2 className="h-3 w-3" /> Success
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 rounded-full bg-destructive/10 px-2 py-0.5 text-xs font-semibold text-destructive">
                        <XCircle className="h-3 w-3" /> Denied
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    {l.risk_score !== null ? (
                      <span className={`rounded-full px-2 py-0.5 font-mono text-xs ${
                        l.risk_score >= 60 ? "bg-destructive/10 text-destructive" :
                        l.risk_score >= 30 ? "bg-warning/10 text-warning" :
                        "bg-success/10 text-success"
                      }`}>{l.risk_score}</span>
                    ) : <span className="text-muted-foreground">—</span>}
                  </td>
                  <td className="px-4 py-3">
                    {l.decision ? (
                      <span className="text-xs uppercase tracking-wider">{l.decision}</span>
                    ) : <span className="text-muted-foreground">—</span>}
                  </td>
                  <td className="px-4 py-3 text-muted-foreground max-w-sm">
                    <div>{l.details ?? "—"}</div>
                    {l.reasons && l.reasons.length > 0 && (
                      <ul className="mt-1 list-disc pl-4 text-xs opacity-80">
                        {l.reasons.map((r, i) => <li key={i}>{r}</li>)}
                      </ul>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    {l.event_type === "access_attempt" && (
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() =>
                          askAI(
                            `Explain this access event for ${l.user_email ?? "user"}: status=${l.status}, decision=${l.decision ?? "n/a"}, risk score ${l.risk_score ?? "n/a"}, reasons: ${(l.reasons ?? []).join("; ") || "none"}. What does this mean and how could the user reduce risk?`,
                          )
                        }
                      >
                        <Sparkles className="mr-1 h-3 w-3" /> Ask AI
                      </Button>
                    )}
                  </td>
                </tr>
              ))}
              {logs.length === 0 && (
                <tr><td colSpan={8} className="px-4 py-12 text-center text-muted-foreground">No events match the filters.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
