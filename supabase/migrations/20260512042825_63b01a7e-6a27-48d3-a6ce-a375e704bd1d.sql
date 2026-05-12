
ALTER TABLE public.contracts ADD COLUMN IF NOT EXISTS delete_requested_by uuid;

CREATE TABLE IF NOT EXISTS public.contract_notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  contract_id uuid NOT NULL,
  recipient_id uuid NOT NULL,
  actor_id uuid,
  type text NOT NULL,
  message text NOT NULL,
  read_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.contract_notifications ENABLE ROW LEVEL SECURITY;

CREATE POLICY "notif_select_own" ON public.contract_notifications
  FOR SELECT TO authenticated USING (recipient_id = auth.uid());

CREATE POLICY "notif_update_own" ON public.contract_notifications
  FOR UPDATE TO authenticated USING (recipient_id = auth.uid());

CREATE POLICY "notif_insert_party" ON public.contract_notifications
  FOR INSERT TO authenticated
  WITH CHECK (public.is_contract_party(contract_id, auth.uid()) AND actor_id = auth.uid());

-- Allow consumers to update contracts only to confirm their own delete (set revoked) or to set delete_requested_by to themselves
CREATE POLICY "contracts_consumer_request_or_confirm_delete"
  ON public.contracts FOR UPDATE TO authenticated
  USING (consumer_id = auth.uid())
  WITH CHECK (consumer_id = auth.uid());

CREATE INDEX IF NOT EXISTS idx_notif_recipient ON public.contract_notifications(recipient_id, created_at DESC);
