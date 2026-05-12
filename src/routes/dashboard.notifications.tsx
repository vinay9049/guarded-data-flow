import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { formatDistanceToNow } from "date-fns";
import { Bell, Loader2, Check, FileEdit, Trash2, X } from "lucide-react";
import { useAuth } from "@/hooks/use-auth";
import { supabase } from "@/integrations/supabase/client";
import { PageHeader } from "@/components/DashboardShell";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/dashboard/notifications")({
  component: NotificationsPage,
});

type Notif = {
  id: string;
  contract_id: string;
  type: string;
  message: string;
  read_at: string | null;
  created_at: string;
};

function iconFor(t: string) {
  if (t === "contract_edited") return <FileEdit className="h-4 w-4 text-primary" />;
  if (t === "delete_requested") return <Trash2 className="h-4 w-4 text-warning" />;
  if (t === "delete_confirmed") return <Check className="h-4 w-4 text-destructive" />;
  if (t === "delete_cancelled") return <X className="h-4 w-4 text-muted-foreground" />;
  return <Bell className="h-4 w-4" />;
}

function NotificationsPage() {
  const { user } = useAuth();
  const [items, setItems] = useState<Notif[]>([]);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    if (!user) return;
    setLoading(true);
    const { data } = await supabase
      .from("contract_notifications")
      .select("id, contract_id, type, message, read_at, created_at")
      .eq("recipient_id", user.id)
      .order("created_at", { ascending: false })
      .limit(100);
    setItems((data ?? []) as Notif[]);
    setLoading(false);
  };

  useEffect(() => { load(); }, [user]);

  const markAllRead = async () => {
    if (!user) return;
    await supabase
      .from("contract_notifications")
      .update({ read_at: new Date().toISOString() })
      .eq("recipient_id", user.id)
      .is("read_at", null);
    load();
  };

  return (
    <div>
      <PageHeader
        title="Notifications"
        subtitle="Contract changes and pending actions"
        actions={
          items.some(i => !i.read_at) ? (
            <Button variant="outline" size="sm" onClick={markAllRead}>Mark all as read</Button>
          ) : undefined
        }
      />
      {loading ? (
        <div className="flex justify-center py-20"><Loader2 className="h-6 w-6 animate-spin text-primary" /></div>
      ) : items.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border p-16 text-center text-muted-foreground">
          No notifications yet.
        </div>
      ) : (
        <div className="overflow-hidden rounded-xl border border-border bg-card shadow-card">
          {items.map(n => (
            <div
              key={n.id}
              className={`flex items-start gap-3 border-b border-border px-4 py-3 last:border-0 ${
                n.read_at ? "" : "bg-primary/5"
              }`}
            >
              <div className="mt-0.5">{iconFor(n.type)}</div>
              <div className="flex-1">
                <div className="text-sm">{n.message}</div>
                <div className="mt-0.5 text-xs text-muted-foreground">
                  {formatDistanceToNow(new Date(n.created_at), { addSuffix: true })}
                </div>
              </div>
              {!n.read_at && <span className="mt-1 h-2 w-2 rounded-full bg-primary" />}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
