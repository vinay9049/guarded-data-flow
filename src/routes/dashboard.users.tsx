import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Users, Loader2, ShieldCheck } from "lucide-react";
import { useAuth } from "@/hooks/use-auth";
import { supabase } from "@/integrations/supabase/client";
import { PageHeader } from "@/components/DashboardShell";

export const Route = createFileRoute("/dashboard/users")({
  component: UsersPage,
});

type U = { id: string; email: string; full_name: string | null; created_at: string; roles: string[] };

function UsersPage() {
  const { role } = useAuth();
  const [rows, setRows] = useState<U[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      const [{ data: profs }, { data: roles }] = await Promise.all([
        supabase.from("profiles").select("*").order("created_at", { ascending: false }),
        supabase.from("user_roles").select("user_id,role"),
      ]);
      const byUser = new Map<string, string[]>();
      (roles ?? []).forEach(r => {
        const arr = byUser.get(r.user_id) ?? [];
        arr.push(r.role);
        byUser.set(r.user_id, arr);
      });
      setRows((profs ?? []).map(p => ({ ...p, roles: byUser.get(p.id) ?? [] })));
      setLoading(false);
    })();
  }, []);

  if (role !== "admin") {
    return <div className="rounded-xl border border-border bg-card p-8 text-center text-muted-foreground">Admins only.</div>;
  }

  return (
    <div>
      <PageHeader title="All users" subtitle="Platform accounts and role assignments" />
      {loading ? (
        <div className="flex justify-center py-20"><Loader2 className="h-6 w-6 animate-spin text-primary" /></div>
      ) : (
        <div className="overflow-hidden rounded-xl border border-border bg-card shadow-card">
          <table className="w-full text-sm">
            <thead className="bg-muted/40 text-xs uppercase tracking-wider text-muted-foreground">
              <tr>
                <th className="px-4 py-3 text-left">User</th>
                <th className="px-4 py-3 text-left">Email</th>
                <th className="px-4 py-3 text-left">Roles</th>
                <th className="px-4 py-3 text-left">Joined</th>
              </tr>
            </thead>
            <tbody>
              {rows.map(u => (
                <tr key={u.id} className="border-t border-border">
                  <td className="px-4 py-3 font-medium">{u.full_name ?? "—"}</td>
                  <td className="px-4 py-3 text-muted-foreground">{u.email}</td>
                  <td className="px-4 py-3">
                    <div className="flex flex-wrap gap-1">
                      {u.roles.map(r => (
                        <span key={r} className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-semibold ${r === "admin" ? "bg-primary/10 text-primary" : r === "provider" ? "bg-accent/30 text-accent-foreground" : "bg-muted text-muted-foreground"}`}>
                          {r === "admin" && <ShieldCheck className="h-3 w-3" />}
                          {r}
                        </span>
                      ))}
                    </div>
                  </td>
                  <td className="px-4 py-3 font-mono text-xs text-muted-foreground">{new Date(u.created_at).toLocaleDateString()}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
