import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Sparkles, Loader2, Save, RotateCcw } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/hooks/use-auth";
import { supabase } from "@/integrations/supabase/client";
import { PageHeader } from "@/components/DashboardShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";

export const Route = createFileRoute("/dashboard/ai-settings")({
  component: AISettingsPage,
});

type Settings = {
  full_access_max: number;
  limited_access_max: number;
  time_based_enabled: boolean;
  frequency_enabled: boolean;
  device_enabled: boolean;
  sensitivity_low_mult: number;
  sensitivity_medium_mult: number;
  sensitivity_high_mult: number;
};

const DEFAULTS: Settings = {
  full_access_max: 30,
  limited_access_max: 60,
  time_based_enabled: true,
  frequency_enabled: true,
  device_enabled: true,
  sensitivity_low_mult: 1.0,
  sensitivity_medium_mult: 1.5,
  sensitivity_high_mult: 2.0,
};

function AISettingsPage() {
  const { role } = useAuth();
  const [s, setS] = useState<Settings>(DEFAULTS);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    (async () => {
      const { data } = await supabase.from("ai_settings").select("*").maybeSingle();
      if (data) setS(data as Settings);
      setLoading(false);
    })();
  }, []);

  if (role !== "admin") {
    return (
      <div className="rounded-xl border border-border bg-card p-8 text-center">
        <Sparkles className="mx-auto mb-3 h-10 w-10 text-muted-foreground" />
        <div className="font-semibold">Admins only</div>
        <p className="mt-1 text-sm text-muted-foreground">
          AI Settings are restricted to platform administrators.
        </p>
      </div>
    );
  }

  const update = <K extends keyof Settings>(k: K, v: Settings[K]) => setS((p) => ({ ...p, [k]: v }));

  const save = async () => {
    if (s.full_access_max < 0 || s.full_access_max > 100 || s.limited_access_max < 0 || s.limited_access_max > 100) {
      toast.error("Thresholds must be between 0 and 100");
      return;
    }
    if (s.full_access_max >= s.limited_access_max) {
      toast.error("Full-access threshold must be lower than limited-access threshold");
      return;
    }
    setSaving(true);
    const { error } = await supabase.from("ai_settings").update({ ...s, updated_at: new Date().toISOString() }).eq("id", true);
    setSaving(false);
    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success("AI settings saved");
  };

  const reset = () => setS(DEFAULTS);

  if (loading) {
    return <div className="flex justify-center py-20"><Loader2 className="h-6 w-6 animate-spin text-primary" /></div>;
  }

  return (
    <div>
      <PageHeader
        title="AI Settings"
        subtitle="Tune how the risk engine evaluates each access request"
        actions={
          <div className="flex gap-2">
            <Button variant="outline" onClick={reset}>
              <RotateCcw className="mr-1 h-4 w-4" /> Defaults
            </Button>
            <Button onClick={save} disabled={saving} className="bg-gradient-primary text-primary-foreground">
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : (<><Save className="mr-1 h-4 w-4" /> Save</>)}
            </Button>
          </div>
        }
      />

      <div className="grid gap-6 lg:grid-cols-2">
        {/* Thresholds */}
        <div className="rounded-xl border border-border bg-card p-5 shadow-card">
          <div className="mb-4 flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-primary" />
            <h3 className="font-semibold">Decision thresholds</h3>
          </div>
          <p className="mb-4 text-xs text-muted-foreground">
            Risk &lt; full → allowed. Between full and limited → restricted. Above limited → denied.
          </p>
          <div className="space-y-4">
            <div>
              <Label htmlFor="full">Full access — max risk score</Label>
              <Input id="full" type="number" min={0} max={100}
                value={s.full_access_max}
                onChange={(e) => update("full_access_max", Number(e.target.value))}
              />
            </div>
            <div>
              <Label htmlFor="limited">Limited access — max risk score</Label>
              <Input id="limited" type="number" min={0} max={100}
                value={s.limited_access_max}
                onChange={(e) => update("limited_access_max", Number(e.target.value))}
              />
            </div>
            <div className="rounded-lg border border-border bg-muted/30 p-3 text-xs text-muted-foreground">
              Preview: <span className="text-success">0–{s.full_access_max - 1} allowed</span> ·{" "}
              <span className="text-warning">{s.full_access_max}–{s.limited_access_max} limited</span> ·{" "}
              <span className="text-destructive">{s.limited_access_max + 1}–100 denied</span>
            </div>
          </div>
        </div>

        {/* Toggles */}
        <div className="rounded-xl border border-border bg-card p-5 shadow-card">
          <div className="mb-4 flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-primary" />
            <h3 className="font-semibold">Detection toggles</h3>
          </div>
          <div className="space-y-4">
            <ToggleRow
              label="Time-based risk"
              description="Add risk for unusual access hours (00:00–06:00 UTC)."
              checked={s.time_based_enabled}
              onChange={(v) => update("time_based_enabled", v)}
            />
            <ToggleRow
              label="Frequency detection"
              description="Add risk when a user makes many access attempts in 1 minute."
              checked={s.frequency_enabled}
              onChange={(v) => update("frequency_enabled", v)}
            />
            <ToggleRow
              label="Device anomaly"
              description="Add risk when access comes from a new or unknown device."
              checked={s.device_enabled}
              onChange={(v) => update("device_enabled", v)}
            />
          </div>
        </div>

        {/* Multipliers */}
        <div className="rounded-xl border border-border bg-card p-5 shadow-card lg:col-span-2">
          <div className="mb-4 flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-primary" />
            <h3 className="font-semibold">Sensitivity multipliers</h3>
          </div>
          <p className="mb-4 text-xs text-muted-foreground">
            Final risk = (frequency + time + device) × sensitivity multiplier. Higher multiplier means stricter rules
            for more sensitive assets.
          </p>
          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <Label className="text-success">Low sensitivity</Label>
              <Input type="number" step="0.1" min={0.1} max={5}
                value={s.sensitivity_low_mult}
                onChange={(e) => update("sensitivity_low_mult", Number(e.target.value))}
              />
            </div>
            <div>
              <Label className="text-warning">Medium sensitivity</Label>
              <Input type="number" step="0.1" min={0.1} max={5}
                value={s.sensitivity_medium_mult}
                onChange={(e) => update("sensitivity_medium_mult", Number(e.target.value))}
              />
            </div>
            <div>
              <Label className="text-destructive">High sensitivity</Label>
              <Input type="number" step="0.1" min={0.1} max={5}
                value={s.sensitivity_high_mult}
                onChange={(e) => update("sensitivity_high_mult", Number(e.target.value))}
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function ToggleRow({
  label, description, checked, onChange,
}: { label: string; description: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <div className="flex items-start justify-between gap-4 rounded-lg border border-border bg-muted/20 p-3">
      <div>
        <div className="text-sm font-medium">{label}</div>
        <div className="text-xs text-muted-foreground">{description}</div>
      </div>
      <Switch checked={checked} onCheckedChange={onChange} />
    </div>
  );
}
