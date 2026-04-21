import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { format } from "date-fns";
import { CalendarIcon, Plus, Ban, Loader2, CheckCircle2, XCircle, MessageSquare } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/hooks/use-auth";
import { supabase } from "@/integrations/supabase/client";
import { logAudit } from "@/lib/audit";
import { PageHeader } from "@/components/DashboardShell";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ContractChatDialog } from "@/components/ContractChatDialog";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/dashboard/contracts")({
  component: ContractsPage,
});

type ContractRow = {
  id: string;
  asset_id: string;
  consumer_id: string;
  expiry_date: string;
  revoked: boolean;
  created_at: string;
  data_assets: { title: string } | null;
  profiles: { email: string; full_name: string | null } | null;
};

function ContractsPage() {
  const { user, role } = useAuth();
  const [rows, setRows] = useState<ContractRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState(false);
  const [chat, setChat] = useState<ContractRow | null>(null);

  const load = async () => {
    if (!user) return;
    setLoading(true);
    const { data: contracts } = await supabase
      .from("contracts")
      .select("*, data_assets(title)")
      .eq("provider_id", user.id)
      .order("created_at", { ascending: false });
    const ids = Array.from(new Set((contracts ?? []).map(c => c.consumer_id)));
    const { data: profs } = ids.length
      ? await supabase.from("profiles").select("id,email,full_name").in("id", ids)
      : { data: [] as any[] };
    const pm = new Map((profs ?? []).map(p => [p.id, p]));
    setRows(((contracts as any[]) ?? []).map(c => ({ ...c, profiles: pm.get(c.consumer_id) ?? null })));
    setLoading(false);
  };

  useEffect(() => { load(); }, [user]);

  if (role !== "provider") {
    return <div className="rounded-xl border border-border bg-card p-8 text-center text-muted-foreground">Providers only.</div>;
  }

  const revoke = async (id: string) => {
    if (!confirm("Revoke this contract? The consumer will lose access immediately.")) return;
    await supabase.from("contracts").update({ revoked: true }).eq("id", id);
    await logAudit({ event_type: "contract_revoked", status: "success", contract_id: id });
    toast.success("Contract revoked");
    load();
  };

  return (
    <div>
      <PageHeader
        title="Contracts"
        subtitle="Time-bound, consumer-specific access grants"
        actions={
          <Dialog open={open} onOpenChange={setOpen}>
            <DialogTrigger asChild>
              <Button className="bg-gradient-primary text-primary-foreground"><Plus className="mr-1 h-4 w-4" /> Issue contract</Button>
            </DialogTrigger>
            <CreateContractDialog onDone={() => { setOpen(false); load(); }} />
          </Dialog>
        }
      />

      {loading ? (
        <div className="flex justify-center py-20"><Loader2 className="h-6 w-6 animate-spin text-primary" /></div>
      ) : rows.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border p-16 text-center text-muted-foreground">
          No contracts yet. Issue one to grant a consumer access to a specific asset.
        </div>
      ) : (
        <div className="overflow-hidden rounded-xl border border-border bg-card shadow-card">
          <table className="w-full text-sm">
            <thead className="bg-muted/40 text-xs uppercase tracking-wider text-muted-foreground">
              <tr>
                <th className="px-4 py-3 text-left">Asset</th>
                <th className="px-4 py-3 text-left">Consumer</th>
                <th className="px-4 py-3 text-left">Expires</th>
                <th className="px-4 py-3 text-left">Status</th>
                <th className="px-4 py-3"></th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => {
                const expired = new Date(r.expiry_date) < new Date();
                const active = !r.revoked && !expired;
                return (
                  <tr key={r.id} className="border-t border-border">
                    <td className="px-4 py-3 font-medium">{r.data_assets?.title ?? "—"}</td>
                    <td className="px-4 py-3 text-muted-foreground">{r.profiles?.full_name ?? r.profiles?.email}</td>
                    <td className="px-4 py-3 font-mono text-xs">{format(new Date(r.expiry_date), "MMM d, yyyy")}</td>
                    <td className="px-4 py-3">
                      {active ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-success/10 px-2 py-0.5 text-xs font-semibold text-success">
                          <CheckCircle2 className="h-3 w-3" /> Active
                        </span>
                      ) : r.revoked ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-destructive/10 px-2 py-0.5 text-xs font-semibold text-destructive">
                          <XCircle className="h-3 w-3" /> Revoked
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded-full bg-warning/10 px-2 py-0.5 text-xs font-semibold text-warning">
                          Expired
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <Button variant="ghost" size="sm" onClick={() => setChat(r)}>
                        <MessageSquare className="mr-1 h-3 w-3" /> Chat
                      </Button>
                      {active && (
                        <Button variant="ghost" size="sm" onClick={() => revoke(r.id)}>
                          <Ban className="mr-1 h-3 w-3" /> Revoke
                        </Button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      {chat && (
        <ContractChatDialog
          open={!!chat}
          onOpenChange={(v) => !v && setChat(null)}
          contractId={chat.id}
          counterpartyId={chat.consumer_id}
          counterpartyLabel={chat.profiles?.full_name ?? chat.profiles?.email ?? "Consumer"}
          assetTitle={chat.data_assets?.title}
        />
      )}
    </div>
  );
}

function CreateContractDialog({ onDone }: { onDone: () => void }) {
  const { user } = useAuth();
  const [assetId, setAssetId] = useState("");
  const [consumerId, setConsumerId] = useState("");
  const [expiry, setExpiry] = useState<Date | undefined>(() => {
    const d = new Date();
    d.setDate(d.getDate() + 30);
    return d;
  });
  const [assets, setAssets] = useState<Array<{ id: string; title: string }>>([]);
  const [consumers, setConsumers] = useState<Array<{ id: string; email: string; full_name: string | null }>>([]);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!user) return;
    (async () => {
      const { data: a } = await supabase.from("data_assets").select("id,title").eq("provider_id", user.id);
      setAssets(a ?? []);

      const { data: profs } = await supabase
        .from("profiles")
        .select("id,email,full_name")
        .order("full_name", { ascending: true });

      setConsumers(profs ?? []);
    })();
  }, [user]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !assetId || !consumerId || !expiry) { toast.error("Fill all fields"); return; }
    if (expiry < new Date()) { toast.error("Expiry must be in the future"); return; }
    setBusy(true);
    const { data, error } = await supabase.from("contracts").insert({
      asset_id: assetId,
      provider_id: user.id,
      consumer_id: consumerId,
      expiry_date: expiry.toISOString(),
    }).select().single();
    setBusy(false);
    if (error) { toast.error(error.message); return; }
    await logAudit({ event_type: "contract_created", status: "success", asset_id: assetId, contract_id: data.id });
    toast.success("Contract issued");
    onDone();
  };

  return (
    <DialogContent className="max-w-lg">
      <DialogHeader><DialogTitle>Issue a secure contract</DialogTitle></DialogHeader>
      <form onSubmit={submit} className="space-y-4">
        <div className="space-y-2">
          <Label>Data asset</Label>
          <Select value={assetId} onValueChange={setAssetId}>
            <SelectTrigger><SelectValue placeholder="Select asset" /></SelectTrigger>
            <SelectContent>
              {assets.map(a => <SelectItem key={a.id} value={a.id}>{a.title}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-2">
          <Label>Authorized consumer</Label>
          <Select value={consumerId} onValueChange={setConsumerId}>
            <SelectTrigger><SelectValue placeholder="Select consumer" /></SelectTrigger>
            <SelectContent>
              {consumers.map(c => (
                <SelectItem key={c.id} value={c.id}>
                  {c.full_name ?? c.email} <span className="text-muted-foreground">· {c.email}</span>
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-2">
          <Label>Expiry date</Label>
          <Popover>
            <PopoverTrigger asChild>
              <Button variant="outline" className={cn("w-full justify-start text-left font-normal", !expiry && "text-muted-foreground")}>
                <CalendarIcon className="mr-2 h-4 w-4" />
                {expiry ? format(expiry, "PPP") : "Pick a date"}
              </Button>
            </PopoverTrigger>
            <PopoverContent className="w-auto p-0" align="start">
              <Calendar
                mode="single"
                selected={expiry}
                onSelect={setExpiry}
                disabled={(d) => d < new Date()}
                initialFocus
                className={cn("p-3 pointer-events-auto")}
              />
            </PopoverContent>
          </Popover>
        </div>
        <Button type="submit" disabled={busy} className="w-full bg-gradient-primary text-primary-foreground">
          {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : "Issue contract"}
        </Button>
      </form>
    </DialogContent>
  );
}
