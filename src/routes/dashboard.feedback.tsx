import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { format } from "date-fns";
import { z } from "zod";
import { Loader2, MessageSquarePlus, CheckCircle2 } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/hooks/use-auth";
import { supabase } from "@/integrations/supabase/client";
import { PageHeader } from "@/components/DashboardShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

export const Route = createFileRoute("/dashboard/feedback")({
  component: FeedbackPage,
});

const schema = z.object({
  category: z.enum(["bug", "feature", "general", "other"]),
  subject: z.string().trim().min(1).max(200),
  message: z.string().trim().min(1).max(4000),
});

type Row = {
  id: string;
  user_id: string;
  category: string;
  subject: string;
  message: string;
  created_at: string;
  resolved: boolean;
};

function FeedbackPage() {
  const { user, role } = useAuth();
  const [category, setCategory] = useState<"bug" | "feature" | "general" | "other">("general");
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    const { data } = await supabase
      .from("app_feedback")
      .select("*")
      .order("created_at", { ascending: false });
    setRows((data ?? []) as Row[]);
    setLoading(false);
  };

  useEffect(() => { if (user) load(); }, [user]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = schema.safeParse({ category, subject, message });
    if (!parsed.success) { toast.error(parsed.error.issues[0].message); return; }
    if (!user) return;
    setBusy(true);
    const { error } = await supabase.from("app_feedback").insert({
      user_id: user.id,
      category,
      subject: subject.trim(),
      message: message.trim(),
    });
    setBusy(false);
    if (error) { toast.error(error.message); return; }
    toast.success("Thanks — your feedback was received");
    setSubject("");
    setMessage("");
    setCategory("general");
    load();
  };

  const markResolved = async (id: string) => {
    const { error } = await supabase.from("app_feedback").update({ resolved: true }).eq("id", id);
    if (error) { toast.error(error.message); return; }
    toast.success("Marked resolved");
    load();
  };

  return (
    <div>
      <PageHeader
        title="Feedback"
        subtitle={role === "admin" ? "All user feedback across the platform" : "Tell us what to improve"}
      />
      <div className="grid gap-6 lg:grid-cols-2">
        <section className="rounded-xl border border-border bg-card p-6 shadow-card">
          <h2 className="flex items-center gap-2 font-display text-lg font-semibold">
            <MessageSquarePlus className="h-5 w-5 text-primary" /> Send feedback
          </h2>
          <form onSubmit={submit} className="mt-4 space-y-4">
            <div className="space-y-2">
              <Label>Category</Label>
              <Select value={category} onValueChange={(v) => setCategory(v as any)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="general">General</SelectItem>
                  <SelectItem value="bug">Bug report</SelectItem>
                  <SelectItem value="feature">Feature request</SelectItem>
                  <SelectItem value="other">Other</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="fb-subject">Subject</Label>
              <Input id="fb-subject" value={subject} onChange={(e) => setSubject(e.target.value)} maxLength={200} required />
            </div>
            <div className="space-y-2">
              <Label htmlFor="fb-message">Message</Label>
              <Textarea id="fb-message" rows={6} value={message} onChange={(e) => setMessage(e.target.value)} maxLength={4000} required />
            </div>
            <Button type="submit" disabled={busy} className="w-full bg-gradient-primary text-primary-foreground">
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : "Submit"}
            </Button>
          </form>
        </section>

        <section className="rounded-xl border border-border bg-card p-6 shadow-card">
          <h2 className="font-display text-lg font-semibold">
            {role === "admin" ? "Inbox" : "Your submissions"}
          </h2>
          {loading ? (
            <div className="flex justify-center py-10"><Loader2 className="h-5 w-5 animate-spin text-primary" /></div>
          ) : rows.length === 0 ? (
            <p className="mt-4 text-sm text-muted-foreground">No feedback yet.</p>
          ) : (
            <div className="mt-4 max-h-[28rem] space-y-3 overflow-y-auto">
              {rows.map((r) => (
                <div key={r.id} className="rounded-lg border border-border bg-muted/20 p-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="rounded-full bg-primary/10 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-primary">
                      {r.category}
                    </span>
                    <span className="text-[10px] text-muted-foreground">
                      {format(new Date(r.created_at), "MMM d, HH:mm")}
                    </span>
                  </div>
                  <div className="mt-1 font-semibold">{r.subject}</div>
                  <p className="mt-1 whitespace-pre-wrap text-sm text-muted-foreground">{r.message}</p>
                  <div className="mt-2 flex items-center justify-between">
                    {r.resolved ? (
                      <span className="inline-flex items-center gap-1 text-xs text-success">
                        <CheckCircle2 className="h-3 w-3" /> Resolved
                      </span>
                    ) : (
                      <span className="text-xs text-muted-foreground">Open</span>
                    )}
                    {role === "admin" && !r.resolved && (
                      <Button size="sm" variant="outline" onClick={() => markResolved(r.id)}>
                        Mark resolved
                      </Button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
