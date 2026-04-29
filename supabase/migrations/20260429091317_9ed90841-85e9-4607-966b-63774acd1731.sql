
-- 1) Breakdown columns on audit_logs
ALTER TABLE public.audit_logs
  ADD COLUMN IF NOT EXISTS frequency_score INTEGER,
  ADD COLUMN IF NOT EXISTS time_score INTEGER,
  ADD COLUMN IF NOT EXISTS device_score INTEGER;

-- 2) ai_settings singleton table
CREATE TABLE IF NOT EXISTS public.ai_settings (
  id BOOLEAN PRIMARY KEY DEFAULT TRUE CHECK (id = TRUE),
  full_access_max INTEGER NOT NULL DEFAULT 30,
  limited_access_max INTEGER NOT NULL DEFAULT 60,
  time_based_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  frequency_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  device_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  sensitivity_low_mult NUMERIC NOT NULL DEFAULT 1.0,
  sensitivity_medium_mult NUMERIC NOT NULL DEFAULT 1.5,
  sensitivity_high_mult NUMERIC NOT NULL DEFAULT 2.0,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

INSERT INTO public.ai_settings (id) VALUES (TRUE)
ON CONFLICT (id) DO NOTHING;

ALTER TABLE public.ai_settings ENABLE ROW LEVEL SECURITY;

CREATE POLICY "ai_settings_select_authenticated"
  ON public.ai_settings FOR SELECT TO authenticated
  USING (TRUE);

CREATE POLICY "ai_settings_update_admin"
  ON public.ai_settings FOR UPDATE TO authenticated
  USING (has_role(auth.uid(), 'admin'::app_role))
  WITH CHECK (has_role(auth.uid(), 'admin'::app_role));

-- 3) Replace evaluate_access_risk with breakdown + dynamic settings
DROP FUNCTION IF EXISTS public.evaluate_access_risk(UUID, UUID, TEXT);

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
  contract_valid BOOLEAN,
  frequency_score INTEGER,
  time_score INTEGER,
  device_score INTEGER
)
LANGUAGE plpgsql
STABLE SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _freq INTEGER := 0;
  _time INTEGER := 0;
  _dev INTEGER := 0;
  _reasons TEXT[] := ARRAY[]::TEXT[];
  _hour INTEGER;
  _recent INTEGER;
  _device_known BOOLEAN;
  _sensitivity TEXT;
  _valid BOOLEAN;
  _decision TEXT;
  _full_max INTEGER;
  _limited_max INTEGER;
  _mult NUMERIC;
  _score INTEGER;
  _s RECORD;
BEGIN
  SELECT * INTO _s FROM public.ai_settings WHERE id = TRUE;
  IF _s IS NULL THEN
    _full_max := 30;
    _limited_max := 60;
  ELSE
    _full_max := _s.full_access_max;
    _limited_max := _s.limited_access_max;
  END IF;

  -- Validate contract
  SELECT EXISTS (
    SELECT 1 FROM public.contracts
    WHERE id = _contract_id
      AND consumer_id = _consumer_id
      AND revoked = FALSE
      AND expiry_date > now()
  ) INTO _valid;

  -- Asset sensitivity
  SELECT da.sensitivity INTO _sensitivity
  FROM public.contracts c
  JOIN public.data_assets da ON da.id = c.asset_id
  WHERE c.id = _contract_id;
  IF _sensitivity IS NULL THEN _sensitivity := 'medium'; END IF;

  -- Frequency contribution
  IF _s IS NULL OR _s.frequency_enabled THEN
    SELECT COUNT(*) INTO _recent
    FROM public.audit_logs
    WHERE user_id = _consumer_id
      AND event_type = 'access_attempt'
      AND created_at > now() - INTERVAL '1 minute';

    IF _recent > 5 THEN
      _freq := 40;
      _reasons := array_append(_reasons, 'High request frequency (>5 in 1 min)');
    ELSIF _recent > 2 THEN
      _freq := 15;
      _reasons := array_append(_reasons, 'Elevated request frequency');
    END IF;
  END IF;

  -- Time of day
  IF _s IS NULL OR _s.time_based_enabled THEN
    _hour := EXTRACT(HOUR FROM now() AT TIME ZONE 'UTC')::INTEGER;
    IF _hour < 6 THEN
      _time := 20;
      _reasons := array_append(_reasons, 'Unusual login time (' || _hour || ':00 UTC)');
    END IF;
  END IF;

  -- Device
  IF _s IS NULL OR _s.device_enabled THEN
    IF _device_fingerprint IS NULL OR _device_fingerprint = '' THEN
      _dev := 25;
      _reasons := array_append(_reasons, 'Unknown device (no fingerprint)');
    ELSE
      SELECT EXISTS (
        SELECT 1 FROM public.known_devices
        WHERE user_id = _consumer_id AND fingerprint = _device_fingerprint
      ) INTO _device_known;
      IF NOT _device_known THEN
        _dev := 25;
        _reasons := array_append(_reasons, 'New device detected');
      END IF;
    END IF;
  END IF;

  -- Sensitivity multiplier
  IF _sensitivity = 'high' THEN
    _mult := COALESCE(_s.sensitivity_high_mult, 2.0);
    _reasons := array_append(_reasons, 'High-sensitivity asset (×' || _mult::TEXT || ' multiplier)');
  ELSIF _sensitivity = 'low' THEN
    _mult := COALESCE(_s.sensitivity_low_mult, 1.0);
  ELSE
    _mult := COALESCE(_s.sensitivity_medium_mult, 1.5);
  END IF;

  _score := ROUND((_freq + _time + _dev) * _mult)::INTEGER;
  IF _score > 100 THEN _score := 100; END IF;

  IF NOT _valid THEN
    _decision := 'denied';
    _reasons := array_prepend('Contract invalid, expired, or revoked', _reasons);
  ELSIF _score > _limited_max THEN
    _decision := 'denied';
  ELSIF _score >= _full_max THEN
    _decision := 'restricted';
  ELSE
    _decision := 'allowed';
  END IF;

  RETURN QUERY SELECT _score, _decision, _reasons, _sensitivity, _valid, _freq, _time, _dev;
END;
$$;

GRANT EXECUTE ON FUNCTION public.evaluate_access_risk(UUID, UUID, TEXT) TO authenticated;
