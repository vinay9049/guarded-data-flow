
-- =========================
-- MESSAGES (per-contract chat)
-- =========================
CREATE TABLE public.messages (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  contract_id UUID NOT NULL REFERENCES public.contracts(id) ON DELETE CASCADE,
  sender_id UUID NOT NULL,
  content TEXT NOT NULL CHECK (char_length(content) BETWEEN 1 AND 4000),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  read_at TIMESTAMPTZ
);

CREATE INDEX idx_messages_contract ON public.messages(contract_id, created_at);

ALTER TABLE public.messages ENABLE ROW LEVEL SECURITY;

-- Helper: is the user a party to this contract?
CREATE OR REPLACE FUNCTION public.is_contract_party(_contract_id UUID, _user_id UUID)
RETURNS BOOLEAN
LANGUAGE SQL
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.contracts
    WHERE id = _contract_id
      AND (provider_id = _user_id OR consumer_id = _user_id)
  )
$$;

CREATE POLICY messages_select_party ON public.messages
FOR SELECT TO authenticated
USING (public.is_contract_party(contract_id, auth.uid()));

CREATE POLICY messages_insert_party ON public.messages
FOR INSERT TO authenticated
WITH CHECK (
  sender_id = auth.uid()
  AND public.is_contract_party(contract_id, auth.uid())
);

CREATE POLICY messages_update_own ON public.messages
FOR UPDATE TO authenticated
USING (sender_id = auth.uid() OR public.is_contract_party(contract_id, auth.uid()));

ALTER PUBLICATION supabase_realtime ADD TABLE public.messages;
ALTER TABLE public.messages REPLICA IDENTITY FULL;

-- =========================
-- APP FEEDBACK (to admin)
-- =========================
CREATE TABLE public.app_feedback (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL,
  category TEXT NOT NULL CHECK (category IN ('bug','feature','general','other')),
  subject TEXT NOT NULL CHECK (char_length(subject) BETWEEN 1 AND 200),
  message TEXT NOT NULL CHECK (char_length(message) BETWEEN 1 AND 4000),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  resolved BOOLEAN NOT NULL DEFAULT FALSE
);

ALTER TABLE public.app_feedback ENABLE ROW LEVEL SECURITY;

CREATE POLICY app_feedback_insert_self ON public.app_feedback
FOR INSERT TO authenticated
WITH CHECK (user_id = auth.uid());

CREATE POLICY app_feedback_select_own ON public.app_feedback
FOR SELECT TO authenticated
USING (user_id = auth.uid() OR public.has_role(auth.uid(), 'admin'));

CREATE POLICY app_feedback_admin_update ON public.app_feedback
FOR UPDATE TO authenticated
USING (public.has_role(auth.uid(), 'admin'));

-- =========================
-- CONTRACT RATINGS (per-contract)
-- =========================
CREATE TABLE public.contract_ratings (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  contract_id UUID NOT NULL REFERENCES public.contracts(id) ON DELETE CASCADE,
  rater_id UUID NOT NULL,
  ratee_id UUID NOT NULL,
  rating INT NOT NULL CHECK (rating BETWEEN 1 AND 5),
  comment TEXT CHECK (comment IS NULL OR char_length(comment) <= 2000),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (contract_id, rater_id)
);

ALTER TABLE public.contract_ratings ENABLE ROW LEVEL SECURITY;

CREATE POLICY contract_ratings_insert_party ON public.contract_ratings
FOR INSERT TO authenticated
WITH CHECK (
  rater_id = auth.uid()
  AND public.is_contract_party(contract_id, auth.uid())
);

CREATE POLICY contract_ratings_select_party_or_admin ON public.contract_ratings
FOR SELECT TO authenticated
USING (
  rater_id = auth.uid()
  OR ratee_id = auth.uid()
  OR public.has_role(auth.uid(), 'admin')
);

-- =========================
-- ACCOUNT DELETION
-- =========================
-- Hard delete the calling user and all their data.
-- Storage objects under the user's folder must also be removed.
CREATE OR REPLACE FUNCTION public.delete_my_account()
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _uid UUID := auth.uid();
BEGIN
  IF _uid IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  -- Remove storage objects belonging to the user (folder = user_id)
  DELETE FROM storage.objects
  WHERE bucket_id = 'data-assets'
    AND (storage.foldername(name))[1] = _uid::text;

  -- Delete app data (contracts/messages/ratings cascade where set)
  DELETE FROM public.messages WHERE sender_id = _uid;
  DELETE FROM public.contract_ratings WHERE rater_id = _uid OR ratee_id = _uid;
  DELETE FROM public.contracts WHERE provider_id = _uid OR consumer_id = _uid;
  DELETE FROM public.data_assets WHERE provider_id = _uid;
  DELETE FROM public.app_feedback WHERE user_id = _uid;
  DELETE FROM public.audit_logs WHERE user_id = _uid;
  DELETE FROM public.user_roles WHERE user_id = _uid;
  DELETE FROM public.profiles WHERE id = _uid;

  -- Finally delete the auth user
  DELETE FROM auth.users WHERE id = _uid;
END;
$$;

REVOKE ALL ON FUNCTION public.delete_my_account() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.delete_my_account() TO authenticated;
