-- ==============================================================================
-- Daheemo - Migration 0008 : Pilote / Gestion, commissions, rappels, documents
-- ------------------------------------------------------------------------------
--   1. Fin des abonnements payants : suppression de la limite de biens par plan
--   2. verification_document_types : documents demandés à l'inscription,
--      définis par le superadmin
--   3. platform_settings : réglages de la plateforme (taux de commission)
--   4. contracts : commission Daheemo par contrat (calculée à la création)
--   5. properties.management_mode + property_management_requests :
--      passage d'un bien de Pilote à Gestion, validé par le superadmin
--   6. payment_reminders + réglages de rappel sur profiles
--
-- Idempotente. À appliquer après la migration 0007.
-- ==============================================================================

-- ------------------------------------------------------------------------------
-- 1. Plus de limite de biens liée à un plan
-- ------------------------------------------------------------------------------
DROP TRIGGER IF EXISTS trg_enforce_property_plan_limit ON public.properties;

-- ------------------------------------------------------------------------------
-- 2. Types de documents de validation (gérés par le superadmin)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.verification_document_types (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  label TEXT NOT NULL CHECK (char_length(label) BETWEEN 2 AND 120),
  description TEXT CHECK (description IS NULL OR char_length(description) <= 300),
  applies_to TEXT NOT NULL DEFAULT 'both' CHECK (applies_to IN ('owner', 'agency', 'both')),
  required BOOLEAN NOT NULL DEFAULT TRUE,
  active BOOLEAN NOT NULL DEFAULT TRUE,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT TIMEZONE('utc'::text, NOW())
);

ALTER TABLE public.verification_document_types ENABLE ROW LEVEL SECURITY;

-- Lisible par tous (le formulaire d'inscription est public) : liste de libellés seulement.
DROP POLICY IF EXISTS "Types de documents lisibles" ON public.verification_document_types;
CREATE POLICY "Types de documents lisibles" ON public.verification_document_types
  FOR SELECT USING (active = TRUE OR public.is_superadmin());
DROP POLICY IF EXISTS "Superadmin gère les types de documents" ON public.verification_document_types;
CREATE POLICY "Superadmin gère les types de documents" ON public.verification_document_types
  FOR ALL USING (public.is_superadmin()) WITH CHECK (public.is_superadmin());

INSERT INTO public.verification_document_types (label, description, applies_to, required, sort_order)
SELECT v.label, v.description, v.applies_to, v.required, v.sort_order
FROM (VALUES
  ('Pièce d''identité (CNI ou passeport)', 'Recto-verso lisible, en cours de validité', 'both', TRUE, 1),
  ('Registre du commerce (RCCM)', 'Obligatoire pour une agence', 'agency', TRUE, 2)
) AS v(label, description, applies_to, required, sort_order)
WHERE NOT EXISTS (SELECT 1 FROM public.verification_document_types);

-- ------------------------------------------------------------------------------
-- 3. Réglages de la plateforme
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.platform_settings (
  key TEXT PRIMARY KEY,
  value JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT TIMEZONE('utc'::text, NOW())
);
ALTER TABLE public.platform_settings ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Superadmin gère les réglages" ON public.platform_settings;
CREATE POLICY "Superadmin gère les réglages" ON public.platform_settings
  FOR ALL USING (public.is_superadmin()) WITH CHECK (public.is_superadmin());

-- Taux à 0 tant que le superadmin ne l'a pas défini : aucune commission inventée.
-- rate_percent : % appliqué ; months : nombre de mois de loyer pris comme base.
INSERT INTO public.platform_settings (key, value)
VALUES ('commission', '{"rate_percent": 0, "months": 1}'::jsonb)
ON CONFLICT (key) DO NOTHING;

-- ------------------------------------------------------------------------------
-- 4. Commission par contrat
-- ------------------------------------------------------------------------------
ALTER TABLE public.contracts
  ADD COLUMN IF NOT EXISTS commission_rate NUMERIC NOT NULL DEFAULT 0 CHECK (commission_rate >= 0 AND commission_rate <= 100),
  ADD COLUMN IF NOT EXISTS commission_months NUMERIC NOT NULL DEFAULT 1 CHECK (commission_months >= 0),
  ADD COLUMN IF NOT EXISTS commission_amount NUMERIC NOT NULL DEFAULT 0 CHECK (commission_amount >= 0),
  ADD COLUMN IF NOT EXISTS commission_status TEXT NOT NULL DEFAULT 'none',
  ADD COLUMN IF NOT EXISTS commission_paid_at TIMESTAMPTZ;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'contracts_commission_status_check') THEN
    ALTER TABLE public.contracts ADD CONSTRAINT contracts_commission_status_check
      CHECK (commission_status IN ('none', 'due', 'paid', 'waived'));
  END IF;
END $$;

-- À la création : le taux vient des réglages, jamais du client.
-- Ensuite : seul le superadmin (ou la clé service_role) peut modifier la commission.
CREATE OR REPLACE FUNCTION public.apply_contract_commission()
RETURNS TRIGGER AS $$
DECLARE
  v_rate NUMERIC := 0;
  v_months NUMERIC := 1;
  v_is_client BOOLEAN := auth.role() IN ('authenticated', 'anon') AND NOT public.is_superadmin();
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF v_is_client THEN
      SELECT COALESCE((value->>'rate_percent')::numeric, 0), COALESCE((value->>'months')::numeric, 1)
        INTO v_rate, v_months
        FROM public.platform_settings WHERE key = 'commission';
      NEW.commission_rate := COALESCE(v_rate, 0);
      NEW.commission_months := COALESCE(v_months, 1);
      NEW.commission_paid_at := NULL;
      NEW.commission_amount := ROUND(NEW.rent_amount * NEW.commission_months * NEW.commission_rate / 100);
      NEW.commission_status := CASE WHEN NEW.commission_amount > 0 THEN 'due' ELSE 'none' END;
    END IF;
  ELSIF v_is_client THEN
    NEW.commission_rate := OLD.commission_rate;
    NEW.commission_months := OLD.commission_months;
    NEW.commission_amount := OLD.commission_amount;
    NEW.commission_status := OLD.commission_status;
    NEW.commission_paid_at := OLD.commission_paid_at;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

DROP TRIGGER IF EXISTS trg_apply_contract_commission ON public.contracts;
CREATE TRIGGER trg_apply_contract_commission
  BEFORE INSERT OR UPDATE ON public.contracts
  FOR EACH ROW EXECUTE FUNCTION public.apply_contract_commission();

CREATE INDEX IF NOT EXISTS idx_contracts_commission_status ON public.contracts (commission_status);

-- ------------------------------------------------------------------------------
-- 5. Pilote / Gestion
-- ------------------------------------------------------------------------------
ALTER TABLE public.properties
  ADD COLUMN IF NOT EXISTS management_mode TEXT NOT NULL DEFAULT 'pilot';

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'properties_management_mode_check') THEN
    ALTER TABLE public.properties ADD CONSTRAINT properties_management_mode_check
      CHECK (management_mode IN ('pilot', 'managed'));
  END IF;
END $$;

-- Un propriétaire ne peut pas se mettre lui-même en "managed" : seul le superadmin.
CREATE OR REPLACE FUNCTION public.guard_management_mode()
RETURNS TRIGGER AS $$
BEGIN
  IF auth.role() IN ('authenticated', 'anon') AND NOT public.is_superadmin() THEN
    IF TG_OP = 'INSERT' THEN
      NEW.management_mode := 'pilot';
    ELSE
      NEW.management_mode := OLD.management_mode;
    END IF;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

DROP TRIGGER IF EXISTS trg_guard_management_mode ON public.properties;
CREATE TRIGGER trg_guard_management_mode
  BEFORE INSERT OR UPDATE ON public.properties
  FOR EACH ROW EXECUTE FUNCTION public.guard_management_mode();

CREATE TABLE IF NOT EXISTS public.property_management_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  property_id UUID NOT NULL REFERENCES public.properties(id) ON DELETE CASCADE,
  direction TEXT NOT NULL DEFAULT 'to_managed' CHECK (direction IN ('to_managed', 'to_pilot')),
  message TEXT CHECK (message IS NULL OR char_length(message) <= 1000),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  decision_note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT TIMEZONE('utc'::text, NOW()),
  decided_at TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS idx_pmr_user ON public.property_management_requests (user_id);
CREATE UNIQUE INDEX IF NOT EXISTS idx_pmr_one_pending ON public.property_management_requests (property_id) WHERE status = 'pending';

ALTER TABLE public.property_management_requests ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Propriétaire voit ses demandes de gestion" ON public.property_management_requests;
CREATE POLICY "Propriétaire voit ses demandes de gestion" ON public.property_management_requests
  FOR SELECT USING (auth.uid() = user_id OR public.is_superadmin());
DROP POLICY IF EXISTS "Propriétaire demande le passage" ON public.property_management_requests;
CREATE POLICY "Propriétaire demande le passage" ON public.property_management_requests
  FOR INSERT WITH CHECK (
    auth.uid() = user_id
    AND status = 'pending'
    AND EXISTS (SELECT 1 FROM public.properties p WHERE p.id = property_id AND p.user_id = auth.uid())
  );
DROP POLICY IF EXISTS "Superadmin décide des demandes de gestion" ON public.property_management_requests;
CREATE POLICY "Superadmin décide des demandes de gestion" ON public.property_management_requests
  FOR UPDATE USING (public.is_superadmin()) WITH CHECK (public.is_superadmin());

-- ------------------------------------------------------------------------------
-- 6. Rappels de paiement
-- ------------------------------------------------------------------------------
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS auto_email_reminders BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS reminder_days_before INTEGER NOT NULL DEFAULT 3 CHECK (reminder_days_before BETWEEN 0 AND 15);

CREATE TABLE IF NOT EXISTS public.payment_reminders (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  contract_id UUID REFERENCES public.contracts(id) ON DELETE SET NULL,
  tenant_id UUID REFERENCES public.tenants(id) ON DELETE SET NULL,
  channel TEXT NOT NULL CHECK (channel IN ('whatsapp', 'sms', 'email')),
  kind TEXT NOT NULL CHECK (kind IN ('upcoming', 'due', 'late')),
  period_month TEXT NOT NULL,
  automatic BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT TIMEZONE('utc'::text, NOW())
);
CREATE INDEX IF NOT EXISTS idx_reminders_user ON public.payment_reminders (user_id, created_at DESC);
-- Un seul e-mail automatique par contrat, mois et type.
CREATE UNIQUE INDEX IF NOT EXISTS idx_reminders_auto_once
  ON public.payment_reminders (contract_id, period_month, kind, channel) WHERE automatic = TRUE;

ALTER TABLE public.payment_reminders ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Propriétaire gère son journal de rappels" ON public.payment_reminders;
CREATE POLICY "Propriétaire gère son journal de rappels" ON public.payment_reminders
  FOR ALL USING (auth.uid() = user_id OR public.is_superadmin())
  WITH CHECK (auth.uid() = user_id AND automatic = FALSE);
