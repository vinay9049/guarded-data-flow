
-- 1. sensitivity on assets
ALTER TABLE public.data_assets
  ADD COLUMN IF NOT EXISTS sensitivity TEXT NOT NULL DEFAULT 'medium'
  CHECK (sensitivity IN ('low','medium','high'));

-- 2. risk fields on audit_logs
ALTER TABLE public.audit_logs
  ADD COLUMN IF NOT EXISTS risk_score INTEGER,
  ADD COLUMN IF NOT EXISTS decision TEXT CHECK (decision IN ('allowed','restricted','denied')),
  ADD COLUMN IF NOT EXISTS reasons TEXT[],
  ADD COLUMN IF NOT EXISTS device_fingerprint TEXT;

-- Allow the new event type 'access_attempt' already permitted; extend insert check
-- (existing policy already includes access_attempt and download — leave as-is)

-- 3. known_devices table
CREATE TABLE IF NOT EXISTS public.known_devices (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL,
  fingerprint TEXT NOT NULL,
  first_seen TIMESTAMPTZ NOT NULL DEFAULT now(),
  last_seen TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, fingerprint)
);

ALTER TABLE public.known_devices ENABLE ROW LEVEL SECURITY;

CREATE POLICY "known_devices_select_own"
  ON public.known_devices FOR SELECT TO authenticated
  USING (user_id = auth.uid());

CREATE POLICY "known_devices_insert_own"
  ON public.known_devices FOR INSERT TO authenticated
  WITH CHECK (user_id = auth.uid());

CREATE POLICY "known_devices_update_own"
  ON public.known_devices FOR UPDATE TO authenticated
  USING (user_id = auth.uid());

-- 4. risk evaluation RPC
CREATE OR REPLACE FUNCTION public.evaluate_access_risk(
  _contract_id UUID,
  _consumer_id UUID,
  _device_fingerprint TEXT
)
RETURNS TABLE (
  risk_score INTEGER,
  decision TEXT,
  reasons TEXT[],
  sensitivity TEXT,
  contract_valid BOOLEAN
)
LANGUAGE plpgsql
STABLE SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _score INTEGER := 0;
  _reasons TEXT[] := ARRAY[]::TEXT[];
  _hour INTEGER;
  _recent INTEGER;
  _device_known BOOLEAN;
  _sensitivity TEXT;
  _valid BOOLEAN;
  _decision TEXT;
  _deny_threshold INTEGER;
  _restrict_threshold INTEGER;
BEGIN
  -- Validate contract
  SELECT EXISTS (
    SELECT 1 FROM public.contracts
    WHERE id = _contract_id
      AND consumer_id = _consumer_id
      AND revoked = FALSE
      AND expiry_date > now()
  ) INTO _valid;

  -- Asset sensitivity from contract
  SELECT da.sensitivity INTO _sensitivity
  FROM public.contracts c
  JOIN public.data_assets da ON da.id = c.asset_id
  WHERE c.id = _contract_id;

  IF _sensitivity IS NULL THEN _sensitivity := 'medium'; END IF;

  -- Frequency: recent access_attempt logs in last 1 minute
  SELECT COUNT(*) INTO _recent
  FROM public.audit_logs
  WHERE user_id = _consumer_id
    AND event_type = 'access_attempt'
    AND created_at > now() - INTERVAL '1 minute';

  IF _recent > 5 THEN
    _score := _score + 40;
    _reasons := array_append(_reasons, 'High request frequency (>5 in 1 min)');
  ELSIF _recent > 2 THEN
    _score := _score + 15;
    _reasons := array_append(_reasons, 'Elevated request frequency');
  END IF;

  -- Time of day (UTC hour) — flag 0-5 as unusual
  _hour := EXTRACT(HOUR FROM now() AT TIME ZONE 'UTC')::INTEGER;
  IF _hour < 6 THEN
    _score := _score + 20;
    _reasons := array_append(_reasons, 'Unusual login time (' || _hour || ':00 UTC)');
  END IF;

  -- Device check
  IF _device_fingerprint IS NULL OR _device_fingerprint = '' THEN
    _score := _score + 25;
    _reasons := array_append(_reasons, 'Unknown device (no fingerprint)');
  ELSE
    SELECT EXISTS (
      SELECT 1 FROM public.known_devices
      WHERE user_id = _consumer_id AND fingerprint = _device_fingerprint
    ) INTO _device_known;

    IF NOT _device_known THEN
      _score := _score + 25;
      _reasons := array_append(_reasons, 'New device detected');
    END IF;
  END IF;

  -- Sensitivity stricter thresholds
  IF _sensitivity = 'high' THEN
    _restrict_threshold := 20;
    _deny_threshold := 45;
    _reasons := array_append(_reasons, 'High-sensitivity asset (stricter rules)');
  ELSIF _sensitivity = 'low' THEN
    _restrict_threshold := 40;
    _deny_threshold := 75;
  ELSE
    _restrict_threshold := 30;
    _deny_threshold := 60;
  END IF;

  IF _score > 100 THEN _score := 100; END IF;

  IF NOT _valid THEN
    _decision := 'denied';
    _reasons := array_prepend('Contract invalid, expired, or revoked', _reasons);
  ELSIF _score >= _deny_threshold THEN
    _decision := 'denied';
  ELSIF _score >= _restrict_threshold THEN
    _decision := 'restricted';
  ELSE
    _decision := 'allowed';
  END IF;

  RETURN QUERY SELECT _score, _decision, _reasons, _sensitivity, _valid;
END;
$$;

GRANT EXECUTE ON FUNCTION public.evaluate_access_risk(UUID, UUID, TEXT) TO authenticated;
