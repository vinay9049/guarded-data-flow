import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { AlertTriangle, Loader2, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/hooks/use-auth";
import { supabase } from "@/integrations/supabase/client";
import { PageHeader } from "@/components/DashboardShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from "@/components/ui/alert-dialog";

export const Route = createFileRoute("/dashboard/settings")({
  component: SettingsPage,
});

function SettingsPage() {
  const { user, signOut } = useAuth();
  const navigate = useNavigate();
  const [confirmText, setConfirmText] = useState("");
  const [busy, setBusy] = useState(false);

  const deleteAccount = async () => {
    if (confirmText !== "DELETE") { toast.error('Type "DELETE" to confirm'); return; }
    setBusy(true);
    const { error } = await supabase.rpc("delete_my_account");
    if (error) {
      setBusy(false);
      toast.error(error.message);
      return;
    }
    await signOut();
    toast.success("Your account has been permanently deleted");
    navigate({ to: "/" });
  };

  return (
    <div>
      <PageHeader title="Settings" subtitle="Manage your account" />
      <div className="space-y-6">
        <section className="rounded-xl border border-border bg-card p-6 shadow-card">
          <h2 className="font-display text-lg font-semibold">Account</h2>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <div>
              <Label className="text-xs text-muted-foreground">Email</Label>
              <div className="mt-1 font-mono text-sm">{user?.email}</div>
            </div>
            <div>
              <Label className="text-xs text-muted-foreground">User ID</Label>
              <div className="mt-1 truncate font-mono text-xs text-muted-foreground">{user?.id}</div>
            </div>
          </div>
        </section>

        <section className="rounded-xl border border-destructive/40 bg-destructive/5 p-6 shadow-card">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-lg bg-destructive/10">
              <AlertTriangle className="h-5 w-5 text-destructive" />
            </div>
            <div className="flex-1">
              <h2 className="font-display text-lg font-semibold text-destructive">Delete account</h2>
              <p className="mt-1 text-sm text-muted-foreground">
                Permanently delete your account, all assets you've uploaded, contracts, messages,
                ratings, and audit history. This cannot be undone.
              </p>
              <AlertDialog>
                <AlertDialogTrigger asChild>
                  <Button variant="destructive" className="mt-4">
                    <Trash2 className="mr-2 h-4 w-4" /> Delete my account
                  </Button>
                </AlertDialogTrigger>
                <AlertDialogContent>
                  <AlertDialogHeader>
                    <AlertDialogTitle>Are you absolutely sure?</AlertDialogTitle>
                    <AlertDialogDescription>
                      This will permanently delete your account and all associated data —
                      assets, contracts, messages, and audit logs. There is no recovery.
                    </AlertDialogDescription>
                  </AlertDialogHeader>
                  <div className="space-y-2">
                    <Label htmlFor="confirm">Type <span className="font-mono font-bold">DELETE</span> to confirm</Label>
                    <Input
                      id="confirm"
                      value={confirmText}
                      onChange={(e) => setConfirmText(e.target.value)}
                      placeholder="DELETE"
                      autoComplete="off"
                    />
                  </div>
                  <AlertDialogFooter>
                    <AlertDialogCancel disabled={busy}>Cancel</AlertDialogCancel>
                    <AlertDialogAction
                      disabled={busy || confirmText !== "DELETE"}
                      onClick={(e) => { e.preventDefault(); deleteAccount(); }}
                      className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                    >
                      {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : "Permanently delete"}
                    </AlertDialogAction>
                  </AlertDialogFooter>
                </AlertDialogContent>
              </AlertDialog>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
