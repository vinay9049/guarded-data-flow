import { useEffect, useState } from "react";
import { formatDistanceToNow } from "date-fns";
import { Sparkles, Activity } from "lucide-react";
import { Link } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";

type Settings = {
  full_access_max: number;
  limited_access_max: number;
};

export function AIEngineCard() {
  const { role } = useAuth();
  const [settings, setSettings] = useState<Settings | null>(null);
  const [last, setLast] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      const [{ data: s }, { data: l }] = await Promise.all([
        supabase.from("ai_settings").select("full_access_max, limited_access_max").maybeSingle(),
        supabase
          .from("audit_logs")
          .select("created_at")
          .eq("event_type", "access_attempt")
          .order("created_at", { ascending: false })
          .limit(1)
          .maybeSingle(),
      ]);
      setSettings(s ?? { full_access_max: 30, limited_access_max: 60 });
      setLast(l?.created_at ?? null);
    })();
  }, []);

  const full = settings?.full_access_max ?? 30;
  const limited = settings?.limited_access_max ?? 60;

  return (
    <div className="rounded-xl border border-primary/30 bg-gradient-card p-5 shadow-card">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary/15 text-primary">
            <Sparkles className="h-5 w-5" />
          </div>
          <div>
            <div className="font-semibold">AI Risk Engine</div>
            <div className="text-xs text-muted-foreground">
              Evaluates each access request based on behavior, time, and activity patterns.
            </div>
          </div>
        </div>
        <div className="flex items-center gap-2 rounded-full border border-success/40 bg-success/10 px-2.5 py-1 text-xs font-semibold text-success">
          <span className="relative flex h-2 w-2">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-success opacity-75" />
            <span className="relative inline-flex h-2 w-2 rounded-full bg-success" />
          </span>
          Active
        </div>
      </div>

      <div className="mt-4 grid gap-2 sm:grid-cols-3">
        <div className="rounded-lg border border-success/30 bg-success/5 p-3">
          <div className="text-[10px] uppercase tracking-wider text-success/80">Risk &lt; {full}</div>
          <div className="mt-1 text-sm font-semibold text-success">Full Access</div>
        </div>
        <div className="rounded-lg border border-warning/30 bg-warning/5 p-3">
          <div className="text-[10px] uppercase tracking-wider text-warning/80">Risk {full}–{limited}</div>
          <div className="mt-1 text-sm font-semibold text-warning">Limited Access</div>
        </div>
        <div className="rounded-lg border border-destructive/30 bg-destructive/5 p-3">
          <div className="text-[10px] uppercase tracking-wider text-destructive/80">Risk &gt; {limited}</div>
          <div className="mt-1 text-sm font-semibold text-destructive">Denied</div>
        </div>
      </div>

      <div className="mt-4 flex items-center justify-between text-xs text-muted-foreground">
        <div className="flex items-center gap-1.5">
          <Activity className="h-3.5 w-3.5" />
          {last ? `Last evaluation ${formatDistanceToNow(new Date(last), { addSuffix: true })}` : "No evaluations yet"}
        </div>
        {role === "admin" && (
          <Link to="/dashboard/ai-settings" className="text-primary hover:underline">
            Configure →
          </Link>
        )}
      </div>
    </div>
  );
}
