import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Upload, FileText, File, Trash2, Loader2, Plus, Pencil } from "lucide-react";
import { z } from "zod";
import { toast } from "sonner";
import { useAuth } from "@/hooks/use-auth";
import { supabase } from "@/integrations/supabase/client";
import { logAudit } from "@/lib/audit";
import { safeUUID } from "@/lib/uuid";
import { PageHeader } from "@/components/DashboardShell";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

export const Route = createFileRoute("/dashboard/assets")({
  component: AssetsPage,
});

type Asset = {
  id: string;
  title: string;
  description: string | null;
  asset_type: string;
  file_name: string | null;
  file_size: number | null;
  file_path: string | null;
  text_content: string | null;
  sensitivity: string;
  created_at: string;
};

const SENS_STYLE: Record<string, string> = {
  low: "bg-success/10 text-success border-success/30",
  medium: "bg-warning/10 text-warning border-warning/30",
  high: "bg-destructive/10 text-destructive border-destructive/30",
};

const schema = z.object({
  title: z.string().trim().min(1).max(120),
  description: z.string().trim().max(500).optional(),
});

function AssetsPage() {
  const { user, role } = useAuth();
  const [assets, setAssets] = useState<Asset[]>([]);
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Asset | null>(null);

  const load = async () => {
    if (!user) return;
    setLoading(true);
    const { data } = await supabase.from("data_assets").select("*").eq("provider_id", user.id).order("created_at", { ascending: false });
    setAssets(data ?? []);
    setLoading(false);
  };

  useEffect(() => { load(); }, [user]);

  if (role !== "provider") {
    return <div className="rounded-xl border border-border bg-card p-8 text-center text-muted-foreground">Providers only.</div>;
  }

  const handleDelete = async (a: Asset) => {
    if (!confirm(`Delete "${a.title}"? This revokes all associated contracts.`)) return;
    if (a.file_path) {
      await supabase.storage.from("data-assets").remove([a.file_path]);
    }
    await supabase.from("data_assets").delete().eq("id", a.id);
    toast.success("Deleted");
    load();
  };

  return (
    <div>
      <PageHeader
        title="Data Assets"
        subtitle="Files and text payloads you can share via contracts"
        actions={
          <Dialog open={open} onOpenChange={setOpen}>
            <DialogTrigger asChild>
              <Button className="bg-gradient-primary text-primary-foreground">
                <Plus className="mr-1 h-4 w-4" /> New asset
              </Button>
            </DialogTrigger>
            <UploadDialog onDone={() => { setOpen(false); load(); }} />
          </Dialog>
        }
      />

      {loading ? (
        <div className="flex justify-center py-20"><Loader2 className="h-6 w-6 animate-spin text-primary" /></div>
      ) : assets.length === 0 ? (
        <EmptyState />
      ) : (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {assets.map((a) => (
            <div key={a.id} className="group rounded-xl border border-border bg-gradient-card p-5 shadow-card">
              <div className="mb-3 flex items-start justify-between">
                <div className="inline-flex h-10 w-10 items-center justify-center rounded-lg bg-primary/10 text-primary">
                  {a.asset_type === "file" ? <File className="h-5 w-5" /> : <FileText className="h-5 w-5" />}
                </div>
                <div className="flex items-center gap-1">
                  <button onClick={() => setEditing(a)} className="text-muted-foreground hover:text-primary" aria-label="Edit asset">
                    <Pencil className="h-4 w-4" />
                  </button>
                  <button onClick={() => handleDelete(a)} className="text-muted-foreground hover:text-destructive" aria-label="Delete asset">
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
              <h3 className="font-semibold">{a.title}</h3>
              {a.description && <p className="mt-1 text-sm text-muted-foreground line-clamp-2">{a.description}</p>}
              <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                <span className="rounded-full border border-border px-2 py-0.5 uppercase tracking-wider">{a.asset_type}</span>
                <span className={`rounded-full border px-2 py-0.5 uppercase tracking-wider ${SENS_STYLE[a.sensitivity] ?? ""}`}>
                  {a.sensitivity} sensitivity
                </span>
                {a.file_name && <span className="truncate">{a.file_name}</span>}
              </div>
            </div>
          ))}
        </div>
      )}
      {editing && (
        <EditAssetDialog
          asset={editing}
          onClose={() => setEditing(null)}
          onSaved={() => { setEditing(null); load(); }}
        />
      )}
    </div>
  );
}

function EmptyState() {
  return (
    <div className="rounded-xl border border-dashed border-border bg-card/40 p-16 text-center">
      <Upload className="mx-auto h-10 w-10 text-muted-foreground" />
      <h3 className="mt-4 font-semibold">No assets yet</h3>
      <p className="mt-1 text-sm text-muted-foreground">Upload a file or paste text to share via a contract.</p>
    </div>
  );
}

function UploadDialog({ onDone }: { onDone: () => void }) {
  const { user } = useAuth();
  const [type, setType] = useState<"file" | "text">("file");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [sensitivity, setSensitivity] = useState<"low" | "medium" | "high">("medium");
  const [file, setFile] = useState<File | null>(null);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    const parsed = schema.safeParse({ title, description });
    if (!parsed.success) { toast.error(parsed.error.issues[0].message); return; }
    if (type === "file" && !file) { toast.error("Choose a file"); return; }
    if (type === "text" && !text.trim()) { toast.error("Enter text content"); return; }

    setBusy(true);
    try {
      let filePath: string | null = null;
      let fileName: string | null = null;
      let fileSize: number | null = null;
      if (type === "file" && file) {
        const path = `${user.id}/${safeUUID()}-${file.name}`;
        const { error: upErr } = await supabase.storage.from("data-assets").upload(path, file);
        if (upErr) throw upErr;
        filePath = path;
        fileName = file.name;
        fileSize = file.size;
      }
      const { data, error } = await supabase.from("data_assets").insert({
        provider_id: user.id,
        title: title.trim(),
        description: description.trim() || null,
        asset_type: type,
        sensitivity,
        text_content: type === "text" ? text : null,
        file_path: filePath,
        file_name: fileName,
        file_size: fileSize,
      }).select().single();
      if (error) throw error;
      await logAudit({ event_type: "upload", status: "success", asset_id: data.id, details: `Uploaded "${title}"` });
      toast.success("Asset created");
      onDone();
    } catch (err: any) {
      toast.error(err.message ?? "Failed to upload");
      await logAudit({ event_type: "upload", status: "denied", details: err.message });
    } finally {
      setBusy(false);
    }
  };

  return (
    <DialogContent className="max-w-lg">
      <DialogHeader>
        <DialogTitle>New data asset</DialogTitle>
      </DialogHeader>
      <form onSubmit={submit} className="space-y-4">
        <div className="space-y-2">
          <Label>Type</Label>
          <RadioGroup value={type} onValueChange={(v) => setType(v as "file" | "text")} className="grid grid-cols-2 gap-2">
            <label className={`cursor-pointer rounded-lg border p-3 text-sm ${type === "file" ? "border-primary bg-primary/10" : "border-border"}`}>
              <RadioGroupItem value="file" className="sr-only" />
              <File className="mb-1 h-4 w-4" /> <div className="font-semibold">File</div>
            </label>
            <label className={`cursor-pointer rounded-lg border p-3 text-sm ${type === "text" ? "border-primary bg-primary/10" : "border-border"}`}>
              <RadioGroupItem value="text" className="sr-only" />
              <FileText className="mb-1 h-4 w-4" /> <div className="font-semibold">Text</div>
            </label>
          </RadioGroup>
        </div>
        <div className="space-y-2">
          <Label htmlFor="title">Title</Label>
          <Input id="title" value={title} onChange={(e) => setTitle(e.target.value)} required maxLength={120} />
        </div>
        <div className="space-y-2">
          <Label htmlFor="desc">Description</Label>
          <Textarea id="desc" value={description} onChange={(e) => setDescription(e.target.value)} rows={2} maxLength={500} />
        </div>
        <div className="space-y-2">
          <Label>Sensitivity level</Label>
          <Select value={sensitivity} onValueChange={(v) => setSensitivity(v as any)}>
            <SelectTrigger><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="low">Low — public-safe data</SelectItem>
              <SelectItem value="medium">Medium — internal data</SelectItem>
              <SelectItem value="high">High — confidential / regulated</SelectItem>
            </SelectContent>
          </Select>
          <p className="text-xs text-muted-foreground">High sensitivity applies stricter AI risk thresholds at access time.</p>
        </div>
        {type === "file" ? (
          <div className="space-y-2">
            <Label htmlFor="file">File</Label>
            <Input id="file" type="file" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
          </div>
        ) : (
          <div className="space-y-2">
            <Label htmlFor="text">Content</Label>
            <Textarea id="text" value={text} onChange={(e) => setText(e.target.value)} rows={6} className="font-mono text-sm" />
          </div>
        )}
        <Button type="submit" disabled={busy} className="w-full bg-gradient-primary text-primary-foreground">
          {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : "Create asset"}
        </Button>
      </form>
    </DialogContent>
  );
}

function EditAssetDialog({ asset, onClose, onSaved }: { asset: Asset; onClose: () => void; onSaved: () => void }) {
  const [title, setTitle] = useState(asset.title);
  const [description, setDescription] = useState(asset.description ?? "");
  const [sensitivity, setSensitivity] = useState<"low" | "medium" | "high">((asset.sensitivity as any) ?? "medium");
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = schema.safeParse({ title, description });
    if (!parsed.success) { toast.error(parsed.error.issues[0].message); return; }
    setBusy(true);
    const { error } = await supabase.from("data_assets").update({
      title: title.trim(),
      description: description.trim() || null,
      sensitivity,
    }).eq("id", asset.id);
    setBusy(false);
    if (error) { toast.error(error.message); return; }
    toast.success("Asset updated");
    onSaved();
  };

  return (
    <Dialog open onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="max-w-lg">
        <DialogHeader><DialogTitle>Edit asset</DialogTitle></DialogHeader>
        <form onSubmit={submit} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="edit-title">Title</Label>
            <Input id="edit-title" value={title} onChange={(e) => setTitle(e.target.value)} required maxLength={120} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="edit-desc">Description</Label>
            <Textarea id="edit-desc" value={description} onChange={(e) => setDescription(e.target.value)} rows={2} maxLength={500} />
          </div>
          <div className="space-y-2">
            <Label>Sensitivity level</Label>
            <Select value={sensitivity} onValueChange={(v) => setSensitivity(v as any)}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="low">Low — public-safe data</SelectItem>
                <SelectItem value="medium">Medium — internal data</SelectItem>
                <SelectItem value="high">High — confidential / regulated</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <Button type="submit" disabled={busy} className="w-full bg-gradient-primary text-primary-foreground">
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : "Save changes"}
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
