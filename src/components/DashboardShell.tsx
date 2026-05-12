import { Link, useLocation, useNavigate } from "@tanstack/react-router";
import { ReactNode } from "react";
import {
  Shield, LayoutDashboard, Upload, FileSignature, Inbox, ScrollText, LogOut, Users,
  MessageSquare, Settings, Sparkles, Bell,
} from "lucide-react";
import { useAuth } from "@/hooks/use-auth";
import { logAudit } from "@/lib/audit";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";

export function DashboardShell({ children }: { children: ReactNode }) {
  const { user, role, signOut } = useAuth();
  const loc = useLocation();
  const navigate = useNavigate();

  const handleLogout = async () => {
    await logAudit({ event_type: "logout", status: "success" });
    await signOut();
    toast.success("Signed out");
    navigate({ to: "/" });
  };

  const nav: Array<{ to: string; label: string; icon: typeof Shield; show: boolean }> = [
    { to: "/dashboard", label: "Overview", icon: LayoutDashboard, show: true },
    { to: "/dashboard/assets", label: "My Assets", icon: Upload, show: role === "provider" },
    { to: "/dashboard/contracts", label: "My Contracts", icon: FileSignature, show: role === "provider" },
    { to: "/dashboard/received", label: "Shared with me", icon: Inbox, show: role === "consumer" },
    { to: "/dashboard/users", label: "All users", icon: Users, show: role === "admin" },
    { to: "/dashboard/audit", label: "Audit log", icon: ScrollText, show: role === "admin" },
    { to: "/dashboard/ai-settings", label: "AI Settings", icon: Sparkles, show: role === "admin" },
    { to: "/dashboard/assistant", label: "AI Assistant", icon: Sparkles, show: true },
    { to: "/dashboard/notifications", label: "Notifications", icon: Bell, show: true },
    { to: "/dashboard/feedback", label: "Feedback", icon: MessageSquare, show: true },
    { to: "/dashboard/settings", label: "Settings", icon: Settings, show: true },
  ];

  return (
    <div className="flex min-h-screen bg-background text-foreground">
      {/* Sidebar */}
      <aside className="hidden w-64 flex-shrink-0 border-r border-sidebar-border bg-sidebar md:flex md:flex-col">
        <div className="flex h-16 items-center gap-2 border-b border-sidebar-border px-6">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-primary shadow-glow">
            <Shield className="h-4 w-4 text-primary-foreground" />
          </div>
          <span className="font-display font-bold">SecureContract</span>
        </div>
        <nav className="flex-1 space-y-1 p-4">
          {nav.filter(n => n.show).map(({ to, label, icon: Icon }) => {
            const active = loc.pathname === to || (to !== "/dashboard" && loc.pathname.startsWith(to));
            return (
              <Link
                key={to}
                to={to}
                className={`flex items-center gap-3 rounded-lg px-3 py-2 text-sm transition ${
                  active
                    ? "bg-sidebar-accent text-sidebar-accent-foreground"
                    : "text-sidebar-foreground hover:bg-sidebar-accent/60"
                }`}
              >
                <Icon className="h-4 w-4" />
                {label}
              </Link>
            );
          })}
        </nav>
        <div className="border-t border-sidebar-border p-4">
          <div className="mb-3 rounded-lg border border-sidebar-border bg-sidebar-accent/40 p-3">
            <div className="truncate text-xs font-medium">{user?.email}</div>
            <div className="mt-1 inline-block rounded-full border border-primary/30 bg-primary/10 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-primary">
              {role ?? "…"}
            </div>
          </div>
          <Button variant="ghost" size="sm" className="w-full justify-start" onClick={handleLogout}>
            <LogOut className="mr-2 h-4 w-4" /> Sign out
          </Button>
        </div>
      </aside>

      {/* Mobile top bar */}
      <div className="flex w-full flex-col">
        <header className="flex h-14 items-center justify-between border-b border-border bg-background px-4 md:hidden">
          <div className="flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-primary">
              <Shield className="h-4 w-4 text-primary-foreground" />
            </div>
            <span className="font-display font-bold">SecureContract</span>
          </div>
          <Button variant="ghost" size="sm" onClick={handleLogout}>
            <LogOut className="h-4 w-4" />
          </Button>
        </header>
        {/* Mobile nav */}
        <nav className="flex gap-1 overflow-x-auto border-b border-border bg-background px-2 py-2 md:hidden">
          {nav.filter(n => n.show).map(({ to, label, icon: Icon }) => {
            const active = loc.pathname === to;
            return (
              <Link
                key={to}
                to={to}
                className={`flex flex-shrink-0 items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs ${
                  active ? "bg-primary/10 text-primary" : "text-muted-foreground"
                }`}
              >
                <Icon className="h-3.5 w-3.5" /> {label}
              </Link>
            );
          })}
        </nav>
        <main className="flex-1 overflow-auto p-6 md:p-8">{children}</main>
      </div>
    </div>
  );
}

export function PageHeader({ title, subtitle, actions }: { title: string; subtitle?: string; actions?: ReactNode }) {
  return (
    <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="font-display text-3xl font-bold tracking-tight">{title}</h1>
        {subtitle && <p className="mt-1 text-sm text-muted-foreground">{subtitle}</p>}
      </div>
      {actions}
    </div>
  );
}
