import { Activity, Clock, Smartphone, ShieldCheck, ShieldAlert, AlertTriangle, Sparkles } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";

export type RiskBreakdown = {
  risk_score: number;
  decision: "allowed" | "restricted" | "denied";
  reasons: string[];
  sensitivity: string;
  frequency_score: number;
  time_score: number;
  device_score: number;
};

function decisionStyle(d: RiskBreakdown["decision"]) {
  if (d === "denied") return { label: "Denied", cls: "border-destructive/40 bg-destructive/5 text-destructive", Icon: ShieldAlert };
  if (d === "restricted") return { label: "Limited Access", cls: "border-warning/40 bg-warning/5 text-warning", Icon: AlertTriangle };
  return { label: "Full Access", cls: "border-success/40 bg-success/5 text-success", Icon: ShieldCheck };
}

function ScoreCard({
  Icon,
  title,
  score,
  max,
  description,
}: {
  Icon: typeof Activity;
  title: string;
  score: number;
  max: number;
  description: string;
}) {
  const pct = Math.min(100, Math.round((score / max) * 100));
  const tone = score === 0 ? "bg-success" : score >= max * 0.7 ? "bg-destructive" : "bg-warning";
  return (
    <div className="rounded-lg border border-border bg-card p-3">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2 text-sm font-semibold">
          <Icon className="h-4 w-4 text-primary" /> {title}
        </div>
        <div className="font-mono text-xs text-muted-foreground">+{score} / {max}</div>
      </div>
      <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-muted">
        <div className={`h-full ${tone}`} style={{ width: `${pct}%` }} />
      </div>
      <p className="mt-2 text-xs text-muted-foreground">{description}</p>
    </div>
  );
}

export function RiskDetailsModal({
  open,
  onOpenChange,
  risk,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  risk: RiskBreakdown | null;
}) {
  if (!risk) return null;
  const ds = decisionStyle(risk.decision);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Sparkles className="h-5 w-5 text-primary" />
            AI Risk Decision Details
          </DialogTitle>
        </DialogHeader>

        <div className={`rounded-lg border p-3 ${ds.cls}`}>
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 font-semibold">
              <ds.Icon className="h-4 w-4" /> {ds.label}
            </div>
            <span className="rounded-full border px-2 py-0.5 font-mono text-xs">
              Risk {risk.risk_score}/100 · {risk.sensitivity} sensitivity
            </span>
          </div>
        </div>

        <div className="space-y-2">
          <div className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            Risk Score Breakdown
          </div>
          <div className="grid gap-2 sm:grid-cols-3">
            <ScoreCard
              Icon={Activity}
              title="Frequency"
              score={risk.frequency_score}
              max={40}
              description="Number of access attempts in the last minute."
            />
            <ScoreCard
              Icon={Clock}
              title="Time of day"
              score={risk.time_score}
              max={20}
              description="Higher between 0–6 UTC (unusual hours)."
            />
            <ScoreCard
              Icon={Smartphone}
              title="Device"
              score={risk.device_score}
              max={25}
              description="Penalty for new or unknown devices."
            />
          </div>
          <div className="text-xs text-muted-foreground">
            Final score = (frequency + time + device) × sensitivity multiplier.
          </div>
        </div>

        {risk.reasons.length > 0 && (
          <div>
            <div className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Why this decision
            </div>
            <ul className="space-y-1 rounded-lg border border-border bg-muted/30 p-3 text-sm">
              {risk.reasons.map((r, i) => (
                <li key={i} className="flex items-start gap-2">
                  <span className="mt-1.5 h-1 w-1 flex-shrink-0 rounded-full bg-primary" />
                  <span>{r}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
