import { supabase } from "@/integrations/supabase/client";

export type NotifType =
  | "contract_edited"
  | "delete_requested"
  | "delete_confirmed"
  | "delete_cancelled";

export async function notifyContract(params: {
  contract_id: string;
  recipient_id: string;
  type: NotifType;
  message: string;
}) {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return;
  await supabase.from("contract_notifications").insert({
    contract_id: params.contract_id,
    recipient_id: params.recipient_id,
    actor_id: user.id,
    type: params.type,
    message: params.message,
  });
}
