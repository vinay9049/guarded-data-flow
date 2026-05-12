import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { format } from "date-fns";
import { Download, FileText, File, Clock, ShieldCheck, ShieldAlert, Loader2, Eye, MessageSquare, AlertTriangle, Sparkles, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/hooks/use-auth";
import { supabase } from "@/integrations/supabase/client";
import { logAudit } from "@/lib/audit";
import { notifyContract } from "@/lib/notify";
import { getDeviceFingerprint } from "@/lib/device";
import { PageHeader } from "@/components/DashboardShell";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ContractChatDialog } from "@/components/ContractChatDialog";
import { RiskDetailsModal, type RiskBreakdown } from "@/components/RiskDetailsModal";
import { useAIAssistant } from "@/hooks/use-ai-assistant";

export const Route = createFileRoute("/dashboard/received")({
  component: ReceivedPage,
});

type Row = {
  id: string;
  asset_id: string;
  provider_id: string;
  expiry_date: string;
  revoked: boolean;
  delete_requested_by: string | null;
  data_assets: {
    id: string;
    title: string;
    description: string | null;
    asset_type: string;
    file_name: string | null;
    file_path: string | null;
    text_content: string | null;
    sensitivity: string;
  } | null;
  profiles: { email: string; full_name: string | null } | null;
};

type RiskResult = RiskBreakdown;

function ReceivedPage() {
  const { user, role } = useAuth();
  const { askAI } = useAIAssistant();
  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);
  const [preview, setPreview] = useState<Row | null>(null);
  const [risk, setRisk] = useState<RiskResult | null>(null);
  const [showDetails, setShowDetails] = useState(false);
  const [chat, setChat] = useState<Row | null>(null);

  const load = async () => {
    if (!user) return;
    setLoading(true);
    const { data: contracts } = await supabase
      .from("contracts")
      .select("id, asset_id, provider_id, expiry_date, revoked, delete_requested_by, data_assets(id,title,description,asset_type,file_name,file_path,text_content,sensitivity)")
      .eq("consumer_id", user.id)
      .order("created_at", { ascending: false });
    const ids = Array.from(new Set((contracts ?? []).map((c: any) => c.provider_id)));
    const { data: profs } = ids.length
      ? await supabase.from("profiles").select("id,email,full_name").in("id", ids)
      : { data: [] as any[] };
    const pm = new Map((profs ?? []).map(p => [p.id, p]));
    setRows(((contracts as any[]) ?? []).map(c => ({ ...c, profiles: pm.get(c.provider_id) ?? null })));
    setLoading(false);
  };

  useEffect(() => { load(); }, [user]);

  if (role !== "consumer") {
    return <div className="rounded-xl border border-border bg-card p-8 text-center text-muted-foreground">Consumers only.</div>;
  }

  const accessAsset = async (row: Row) => {
    if (!user || !row.data_assets) return;
    const fp = await getDeviceFingerprint();

    // AI risk-based smart contract evaluation
    const { data: evalData, error: evalErr } = await supabase.rpc("evaluate_access_risk", {
      _contract_id: row.id,
      _consumer_id: user.id,
      _device_fingerprint: fp,
    });

    if (evalErr || !evalData || evalData.length === 0) {
      toast.error("Could not evaluate access risk");
      return;
    }
    const r = evalData[0] as RiskResult & { contract_valid: boolean };
    const reasons = r.reasons ?? [];
    const breakdownExtras = {
      frequency_score: r.frequency_score,
      time_score: r.time_score,
      device_score: r.device_score,
    };

    if (r.decision === "denied") {
      await logAudit({
        event_type: "access_attempt",
        status: "denied",
        asset_id: row.asset_id,
        contract_id: row.id,
        risk_score: r.risk_score,
        decision: "denied",
        reasons,
        device_fingerprint: fp,
        details: `Denied (risk ${r.risk_score})`,
        ...breakdownExtras,
      });
      setRisk(r);
      setPreview(row);
      toast.error(`Access denied — risk score ${r.risk_score}`);
      return;
    }

    await logAudit({
      event_type: "access_attempt",
      status: "success",
      asset_id: row.asset_id,
      contract_id: row.id,
      risk_score: r.risk_score,
      decision: r.decision,
      reasons,
      device_fingerprint: fp,
      details: `${r.decision === "restricted" ? "Limited" : "Full"} access (risk ${r.risk_score})`,
      ...breakdownExtras,
    });
    setRisk(r);
    setPreview(row);
  };

  const download = async (row: Row) => {
    if (!row.data_assets?.file_path) return;
    if (risk?.decision === "restricted") {
      toast.error("Download blocked — limited access mode");
      return;
    }
    const { data, error } = await supabase.storage
      .from("data-assets")
      .createSignedUrl(row.data_assets.file_path, 60);
    if (error || !data) {
      toast.error("Download failed");
      await logAudit({ event_type: "download", status: "denied", asset_id: row.asset_id, contract_id: row.id });
      return;
    }
    await logAudit({ event_type: "download", status: "success", asset_id: row.asset_id, contract_id: row.id });
    window.open(data.signedUrl, "_blank");
  };

  const requestDelete = async (r: Row) => {
    if (!user) return;
    if (r.delete_requested_by === user.id) {
      toast.info("Delete already requested. Waiting for provider to confirm.");
      return;
    }
    if (r.delete_requested_by && r.delete_requested_by !== user.id) {
      // provider requested earlier — consumer confirms => delete
      const { error } = await supabase.from("contracts").delete().eq("id", r.id);
      if (error) { toast.error(error.message); return; }
      await notifyContract({
        contract_id: r.id,
        recipient_id: r.provider_id,
        type: "delete_confirmed",
        message: `Consumer confirmed deletion of contract for "${r.data_assets?.title ?? "asset"}".`,
      });
      toast.success("Contract deleted");
      load();
      return;
    }
    if (!confirm("Request deletion of this contract? The provider must confirm before it is deleted.")) return;
    const { error } = await supabase.from("contracts").update({ delete_requested_by: user.id }).eq("id", r.id);
    if (error) { toast.error(error.message); return; }
    await notifyContract({
      contract_id: r.id,
      recipient_id: r.provider_id,
      type: "delete_requested",
      message: `Consumer requested to delete the contract for "${r.data_assets?.title ?? "asset"}".`,
    });
    toast.success("Delete request sent — awaiting provider approval");
    load();
  };

  const cancelDelete = async (r: Row) => {
    if (!user || r.delete_requested_by !== user.id) return;
    await supabase.from("contracts").update({ delete_requested_by: null }).eq("id", r.id);
    await notifyContract({
      contract_id: r.id,
      recipient_id: r.provider_id,
      type: "delete_cancelled",
      message: `Consumer cancelled the delete request for "${r.data_assets?.title ?? "asset"}".`,
    });
    toast.success("Delete request cancelled");
    load();
  };

  return (
    <div>
      <PageHeader title="Shared with me" subtitle="Data assets under active contracts" />
      {loading ? (
        <div className="flex justify-center py-20"><Loader2 className="h-6 w-6 animate-spin text-primary" /></div>
      ) : rows.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border p-16 text-center text-muted-foreground">
          No contracts yet. Ask a provider to issue one to your account.
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {rows.map((r) => {
            const expired = new Date(r.expiry_date) < new Date();
            const active = !r.revoked && !expired;
            const providerWantsDelete = r.delete_requested_by && r.delete_requested_by === r.provider_id;
            const meWantsDelete = user && r.delete_requested_by === user.id;
            return (
              <div key={r.id} className="rounded-xl border border-border bg-gradient-card p-5 shadow-card">
                <div className="mb-3 inline-flex h-10 w-10 items-center justify-center rounded-lg bg-primary/10 text-primary">
                  {r.data_assets?.asset_type === "file" ? <File className="h-5 w-5" /> : <FileText className="h-5 w-5" />}
                </div>
                <h3 className="font-semibold">{r.data_assets?.title}</h3>
                <div className="mt-1 text-xs text-muted-foreground">
                  From {r.profiles?.full_name ?? r.profiles?.email}
                </div>
                <div className="mt-3 flex items-center gap-1.5 text-xs text-muted-foreground">
                  <Clock className="h-3 w-3" />
                  {active ? `Expires ${format(new Date(r.expiry_date), "MMM d, yyyy")}` : r.revoked ? "Revoked" : "Expired"}
                </div>
                {providerWantsDelete && (
                  <div className="mt-2 rounded-md border border-warning/30 bg-warning/5 px-2 py-1 text-[11px] text-warning">
                    Provider requested deletion. Confirm to remove.
                  </div>
                )}
                {meWantsDelete && (
                  <div className="mt-2 rounded-md border border-warning/30 bg-warning/5 px-2 py-1 text-[11px] text-warning">
                    Awaiting provider approval to delete.
                  </div>
                )}
                <div className="mt-4 flex gap-2">
                  <Button size="sm" disabled={!active} onClick={() => accessAsset(r)} className="flex-1 bg-gradient-primary text-primary-foreground">
                    {active ? (<><Eye className="mr-1 h-3.5 w-3.5" /> Access</>) : "Unavailable"}
                  </Button>
                  <Button size="sm" variant="outline" onClick={() => setChat(r)}>
                    <MessageSquare className="h-3.5 w-3.5" />
                  </Button>
                  {meWantsDelete ? (
                    <Button size="sm" variant="outline" onClick={() => cancelDelete(r)}>
                      Cancel
                    </Button>
                  ) : (
                    <Button size="sm" variant="outline" onClick={() => requestDelete(r)} className="text-destructive">
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      <Dialog open={!!preview} onOpenChange={(o) => { if (!o) { setPreview(null); setRisk(null); } }}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              {risk?.decision === "denied" ? (
                <ShieldAlert className="h-5 w-5 text-destructive" />
              ) : risk?.decision === "restricted" ? (
                <AlertTriangle className="h-5 w-5 text-warning" />
              ) : (
                <ShieldCheck className="h-5 w-5 text-success" />
              )}
              {preview?.data_assets?.title}
            </DialogTitle>
          </DialogHeader>

          {risk && (
            <div
              className={`rounded-lg border p-3 text-xs ${
                risk.decision === "denied"
                  ? "border-destructive/40 bg-destructive/5 text-destructive"
                  : risk.decision === "restricted"
                  ? "border-warning/40 bg-warning/5 text-warning"
                  : "border-success/40 bg-success/5 text-success"
              }`}
            >
              <div className="flex items-center justify-between font-semibold">
                <span>
                  {risk.decision === "denied"
                    ? "Access denied by AI policy"
                    : risk.decision === "restricted"
                    ? "Limited access — preview only"
                    : "Full access granted"}
                </span>
                <span className="rounded-full border px-2 py-0.5 font-mono">
                  Risk {risk.risk_score}/100 · {risk.sensitivity}
                </span>
              </div>
              {risk.reasons.length > 0 && (
                <ul className="mt-2 list-disc pl-4 opacity-90">
                  {risk.reasons.map((r, i) => <li key={i}>{r}</li>)}
                </ul>
              )}
              <div className="mt-2 flex items-center justify-between gap-2">
                <span className="opacity-75">
                  Contract expires {preview && format(new Date(preview.expiry_date), "PPP")}. Recorded in the audit log.
                </span>
                <div className="flex gap-2">
                  <Button size="sm" variant="outline" onClick={() => setShowDetails(true)}>
                    <Sparkles className="mr-1 h-3 w-3" /> View AI Details
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      const q =
                        risk?.decision === "denied"
                          ? `Why was my access to "${preview?.data_assets?.title}" denied? My risk score was ${risk?.risk_score}.`
                          : risk?.decision === "restricted"
                          ? `Why is my access to "${preview?.data_assets?.title}" limited? Risk score ${risk?.risk_score}.`
                          : `Explain my access decision for "${preview?.data_assets?.title}" (risk ${risk?.risk_score}).`;
                      askAI(q);
                    }}
                  >
                    <Sparkles className="mr-1 h-3 w-3" /> Ask AI
                  </Button>
                </div>
              </div>
            </div>
          )}

          {risk?.decision !== "denied" && preview?.data_assets?.description && (
            <p className="text-sm text-muted-foreground">{preview.data_assets.description}</p>
          )}

          {risk?.decision !== "denied" && preview?.data_assets?.asset_type === "text" ? (
            <pre className="max-h-96 overflow-auto rounded-lg border border-border bg-muted/30 p-4 text-sm font-mono whitespace-pre-wrap">
              {preview?.data_assets?.text_content}
            </pre>
          ) : risk?.decision !== "denied" && preview?.data_assets?.asset_type === "file" ? (
            <div className="rounded-lg border border-border bg-muted/30 p-4">
              <div className="mb-3 text-sm font-medium">{preview?.data_assets?.file_name}</div>
              <Button
                onClick={() => preview && download(preview)}
                disabled={risk?.decision === "restricted"}
                className="bg-gradient-primary text-primary-foreground"
              >
                <Download className="mr-1 h-4 w-4" />
                {risk?.decision === "restricted" ? "Download blocked (limited access)" : "Download file"}
              </Button>
            </div>
          ) : null}
        </DialogContent>
      </Dialog>
      <RiskDetailsModal open={showDetails} onOpenChange={setShowDetails} risk={risk} />
      {chat && (
        <ContractChatDialog
          open={!!chat}
          onOpenChange={(v) => !v && setChat(null)}
          contractId={chat.id}
          counterpartyId={chat.provider_id}
          counterpartyLabel={chat.profiles?.full_name ?? chat.profiles?.email ?? "Provider"}
          assetTitle={chat.data_assets?.title ?? undefined}
        />
      )}
    </div>
  );
}
