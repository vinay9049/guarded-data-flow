import { supabase } from "@/integrations/supabase/client";

export type AuditEvent =
  | "login"
  | "logout"
  | "signup"
  | "upload"
  | "contract_created"
  | "contract_revoked"
  | "access_attempt"
  | "download";

export async function logAudit(params: {
  event_type: AuditEvent;
  status: "success" | "denied";
  details?: string;
  asset_id?: string;
  contract_id?: string;
  risk_score?: number;
  decision?: "allowed" | "restricted" | "denied";
  reasons?: string[];
  device_fingerprint?: string;
}) {
  try {
    const { data: { user } } = await supabase.auth.getUser();
    await supabase.from("audit_logs").insert({
      user_id: user?.id ?? null,
      user_email: user?.email ?? null,
      event_type: params.event_type,
      status: params.status,
      details: params.details ?? null,
      asset_id: params.asset_id ?? null,
      contract_id: params.contract_id ?? null,
      risk_score: params.risk_score ?? null,
      decision: params.decision ?? null,
      reasons: params.reasons ?? null,
      device_fingerprint: params.device_fingerprint ?? null,
    });
  } catch (e) {
    console.error("audit log failed", e);
  }
}
