-- Roles enum
CREATE TYPE public.app_role AS ENUM ('admin', 'provider', 'consumer');

-- Profiles
CREATE TABLE public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email TEXT NOT NULL,
  full_name TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

-- User roles (separate table, per security guidelines)
CREATE TABLE public.user_roles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role public.app_role NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, role)
);
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;

-- Security-definer has_role
CREATE OR REPLACE FUNCTION public.has_role(_user_id UUID, _role public.app_role)
RETURNS BOOLEAN
LANGUAGE SQL
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role = _role
  )
$$;

-- Data assets
CREATE TABLE public.data_assets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  provider_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  description TEXT,
  asset_type TEXT NOT NULL CHECK (asset_type IN ('file','text')),
  text_content TEXT,
  file_path TEXT,
  file_name TEXT,
  file_size BIGINT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.data_assets ENABLE ROW LEVEL SECURITY;

-- Contracts
CREATE TABLE public.contracts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  asset_id UUID NOT NULL REFERENCES public.data_assets(id) ON DELETE CASCADE,
  provider_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  consumer_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  expiry_date TIMESTAMPTZ NOT NULL,
  revoked BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.contracts ENABLE ROW LEVEL SECURITY;
CREATE INDEX idx_contracts_consumer ON public.contracts(consumer_id);
CREATE INDEX idx_contracts_provider ON public.contracts(provider_id);
CREATE INDEX idx_contracts_asset ON public.contracts(asset_id);

-- Audit logs
CREATE TABLE public.audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  user_email TEXT,
  event_type TEXT NOT NULL, -- login, upload, access_attempt, contract_created, logout
  status TEXT NOT NULL CHECK (status IN ('success','denied')),
  details TEXT,
  asset_id UUID,
  contract_id UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;
CREATE INDEX idx_audit_created ON public.audit_logs(created_at DESC);

-- Contract validity check (server-side "smart contract" logic)
CREATE OR REPLACE FUNCTION public.is_contract_valid(_contract_id UUID, _consumer_id UUID)
RETURNS BOOLEAN
LANGUAGE SQL
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.contracts
    WHERE id = _contract_id
      AND consumer_id = _consumer_id
      AND revoked = FALSE
      AND expiry_date > now()
  )
$$;

-- Check if consumer has any valid contract for an asset
CREATE OR REPLACE FUNCTION public.consumer_can_access_asset(_asset_id UUID, _consumer_id UUID)
RETURNS BOOLEAN
LANGUAGE SQL
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.contracts
    WHERE asset_id = _asset_id
      AND consumer_id = _consumer_id
      AND revoked = FALSE
      AND expiry_date > now()
  )
$$;

-- Profile auto-create trigger
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _role public.app_role;
BEGIN
  INSERT INTO public.profiles (id, email, full_name)
  VALUES (
    NEW.id,
    NEW.email,
    COALESCE(NEW.raw_user_meta_data->>'full_name', NEW.email)
  );

  _role := COALESCE((NEW.raw_user_meta_data->>'role')::public.app_role, 'consumer');
  INSERT INTO public.user_roles (user_id, role) VALUES (NEW.id, _role);

  RETURN NEW;
END;
$$;

CREATE TRIGGER on_auth_user_created
AFTER INSERT ON auth.users
FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- ============ RLS POLICIES ============

-- Profiles: users can read all (so providers can see consumer list), only update own
CREATE POLICY "profiles_select_all" ON public.profiles FOR SELECT TO authenticated USING (TRUE);
CREATE POLICY "profiles_update_own" ON public.profiles FOR UPDATE TO authenticated USING (auth.uid() = id);

-- User roles: users see own roles; admins see all
CREATE POLICY "user_roles_select_own" ON public.user_roles FOR SELECT TO authenticated
  USING (auth.uid() = user_id OR public.has_role(auth.uid(), 'admin'));
CREATE POLICY "user_roles_admin_all" ON public.user_roles FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'admin')) WITH CHECK (public.has_role(auth.uid(), 'admin'));

-- Data assets: providers manage their own; consumers can view assets they have valid contracts for; admins view all
CREATE POLICY "assets_provider_all" ON public.data_assets FOR ALL TO authenticated
  USING (provider_id = auth.uid()) WITH CHECK (provider_id = auth.uid() AND public.has_role(auth.uid(),'provider'));
CREATE POLICY "assets_admin_select" ON public.data_assets FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(),'admin'));
CREATE POLICY "assets_consumer_select" ON public.data_assets FOR SELECT TO authenticated
  USING (public.consumer_can_access_asset(id, auth.uid()));

-- Contracts
CREATE POLICY "contracts_provider_manage" ON public.contracts FOR ALL TO authenticated
  USING (provider_id = auth.uid())
  WITH CHECK (provider_id = auth.uid() AND public.has_role(auth.uid(),'provider'));
CREATE POLICY "contracts_consumer_select" ON public.contracts FOR SELECT TO authenticated
  USING (consumer_id = auth.uid());
CREATE POLICY "contracts_admin_select" ON public.contracts FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(),'admin'));

-- Audit logs: any authenticated user can insert their own events; only admins can read
CREATE POLICY "audit_insert_self" ON public.audit_logs FOR INSERT TO authenticated
  WITH CHECK (user_id = auth.uid() OR user_id IS NULL);
CREATE POLICY "audit_admin_select" ON public.audit_logs FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(),'admin'));
CREATE POLICY "audit_select_own" ON public.audit_logs FOR SELECT TO authenticated
  USING (user_id = auth.uid());

-- Storage bucket for data assets (private)
INSERT INTO storage.buckets (id, name, public) VALUES ('data-assets', 'data-assets', false)
ON CONFLICT (id) DO NOTHING;

-- Storage policies: providers upload/manage own (path starts with their user id)
CREATE POLICY "assets_storage_provider_insert" ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'data-assets' AND (storage.foldername(name))[1] = auth.uid()::text);
CREATE POLICY "assets_storage_provider_select" ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'data-assets' AND (storage.foldername(name))[1] = auth.uid()::text);
CREATE POLICY "assets_storage_provider_delete" ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'data-assets' AND (storage.foldername(name))[1] = auth.uid()::text);
-- Consumers can read files if they have a valid contract for the asset containing this file_path
CREATE POLICY "assets_storage_consumer_select" ON storage.objects FOR SELECT TO authenticated
  USING (
    bucket_id = 'data-assets' AND EXISTS (
      SELECT 1 FROM public.data_assets a
      WHERE a.file_path = storage.objects.name
        AND public.consumer_can_access_asset(a.id, auth.uid())
    )
  );
CREATE POLICY "assets_storage_admin_select" ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'data-assets' AND public.has_role(auth.uid(),'admin'));