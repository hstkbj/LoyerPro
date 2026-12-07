-- ==============================================================================
-- 0011 : plusieurs types / usages par bien, état du bien, brouillons,
--        gestion Daheemo (commission sur contrat créé par le superadmin)
-- Idempotent.
-- ==============================================================================

-- 1. Nouvelles colonnes
ALTER TABLE public.properties
  ADD COLUMN IF NOT EXISTS types TEXT[] NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS usage_categories TEXT[] NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS property_condition TEXT;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'properties_property_condition_check') THEN
    ALTER TABLE public.properties ADD CONSTRAINT properties_property_condition_check
      CHECK (property_condition IS NULL OR property_condition IN ('new_build', 'recent_build', 'renovated', 'good'));
  END IF;
END $$;

-- 2. Nouveaux noms de types
UPDATE public.properties SET type = 'Entrée coucher' WHERE type = 'Chambre seule';
UPDATE public.properties SET type = 'Maison personnelle' WHERE type = 'Maison';
UPDATE public.properties SET type = 'Appartement' WHERE type = 'Colocation';
UPDATE public.properties SET type = 'Bureau' WHERE type = 'Bureau / Commerce';

-- 3. Reprise de l'ancien type / usage unique dans les listes
UPDATE public.properties SET types = ARRAY[type] WHERE COALESCE(array_length(types, 1), 0) = 0 AND type IS NOT NULL;
UPDATE public.properties SET usage_categories = ARRAY[usage_category] WHERE COALESCE(array_length(usage_categories, 1), 0) = 0 AND usage_category IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_properties_types ON public.properties USING GIN (types);
CREATE INDEX IF NOT EXISTS idx_properties_usage_categories ON public.properties USING GIN (usage_categories);

-- 4. Demandes de gestion déjà enregistrées : mêmes renommages dans les listes de types
UPDATE public.management_requests
   SET property_types = (
     SELECT COALESCE(array_agg(DISTINCT CASE t
       WHEN 'Chambre seule' THEN 'Entrée coucher'
       WHEN 'Maison' THEN 'Maison personnelle'
       WHEN 'Colocation' THEN 'Appartement'
       ELSE t END), '{}')
     FROM unnest(property_types) AS t)
 WHERE property_types IS NOT NULL;

-- 5. Commission : un contrat créé par le superadmin pour un bien en Gestion reçoit aussi
--    la commission des réglages (sauf si le superadmin la renseigne lui-même).
CREATE OR REPLACE FUNCTION public.apply_contract_commission()
RETURNS TRIGGER AS $$
DECLARE
  v_rate NUMERIC := 0;
  v_months NUMERIC := 1;
  v_role_client BOOLEAN := auth.role() IN ('authenticated', 'anon');
  v_is_client BOOLEAN := v_role_client AND NOT public.is_superadmin();
  v_admin_default BOOLEAN := v_role_client AND public.is_superadmin()
                             AND COALESCE(NEW.commission_amount, 0) = 0 AND COALESCE(NEW.commission_rate, 0) = 0;
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF v_is_client OR v_admin_default THEN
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
