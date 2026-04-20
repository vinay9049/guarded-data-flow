-- 1. Fix privilege escalation: restrict signup role to provider/consumer only
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  _role public.app_role;
BEGIN
  INSERT INTO public.profiles (id, email, full_name)
  VALUES (
    NEW.id,
    NEW.email,
    COALESCE(NEW.raw_user_meta_data->>'full_name', NEW.email)
  );

  _role := CASE
    WHEN (NEW.raw_user_meta_data->>'role') = 'provider' THEN 'provider'::public.app_role
    ELSE 'consumer'::public.app_role
  END;
  INSERT INTO public.user_roles (user_id, role) VALUES (NEW.id, _role);

  RETURN NEW;
END;
$function$;

-- Ensure the trigger exists on auth.users
DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- 2. Narrow profiles SELECT policy: only self, or users sharing a contract
DROP POLICY IF EXISTS profiles_select_all ON public.profiles;

CREATE POLICY profiles_select_self_or_contract_party
ON public.profiles
FOR SELECT
TO authenticated
USING (
  auth.uid() = id
  OR has_role(auth.uid(), 'admin'::public.app_role)
  OR EXISTS (
    SELECT 1 FROM public.contracts c
    WHERE (c.provider_id = auth.uid() AND c.consumer_id = profiles.id)
       OR (c.consumer_id = auth.uid() AND c.provider_id = profiles.id)
  )
);

-- Allow providers to discover consumers (needed for contract creation picker)
CREATE POLICY profiles_provider_can_see_consumers
ON public.profiles
FOR SELECT
TO authenticated
USING (
  has_role(auth.uid(), 'provider'::public.app_role)
  AND has_role(profiles.id, 'consumer'::public.app_role)
);

-- 3. Harden audit_logs: enforce user_id = auth.uid() and constrain event_type
DROP POLICY IF EXISTS audit_insert_self ON public.audit_logs;

CREATE POLICY audit_insert_self
ON public.audit_logs
FOR INSERT
TO authenticated
WITH CHECK (
  user_id = auth.uid()
  AND event_type IN (
    'login','logout','signup','upload',
    'contract_created','contract_revoked',
    'access_attempt','download'
  )
);

ALTER TABLE public.audit_logs
  DROP CONSTRAINT IF EXISTS audit_logs_event_type_check;
ALTER TABLE public.audit_logs
  ADD CONSTRAINT audit_logs_event_type_check
  CHECK (event_type IN (
    'login','logout','signup','upload',
    'contract_created','contract_revoked',
    'access_attempt','download'
  ));

-- 4. Tighten storage: require 'provider' role to upload to data-assets bucket
DROP POLICY IF EXISTS assets_storage_provider_insert ON storage.objects;

CREATE POLICY assets_storage_provider_insert
ON storage.objects
FOR INSERT
TO authenticated
WITH CHECK (
  bucket_id = 'data-assets'
  AND (storage.foldername(name))[1] = auth.uid()::text
  AND public.has_role(auth.uid(), 'provider'::public.app_role)
);
