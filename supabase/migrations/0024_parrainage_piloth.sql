-- ==============================================================================
-- 0024 : Parrainage Piloth (entre propriétaires inscrits)
--  * taux réglables par le gestionnaire / superadmin (platform_settings 'referral')
--  * gains de parrainage (referral_rewards) : un gain par bien et par niveau,
--    créé quand la commission de location du contrat est encaissée ('paid')
--  * lecture sécurisée du suivi pour le parrain (my_referral_summary)
-- Idempotent.
-- ==============================================================================

-- 1. Taux (niveau 1 : parrain direct, niveau 2 : parrain du parrain)
INSERT INTO public.platform_settings (key, value)
VALUES ('referral', '{"level1_percent": 40, "level2_percent": 20}'::jsonb)
ON CONFLICT (key) DO NOTHING;

DROP POLICY IF EXISTS "Lecture publique du taux de parrainage" ON public.platform_settings;
CREATE POLICY "Lecture publique du taux de parrainage" ON public.platform_settings
  FOR SELECT USING (key = 'referral');

DROP POLICY IF EXISTS "Gestionnaire règle le parrainage" ON public.platform_settings;
CREATE POLICY "Gestionnaire règle le parrainage" ON public.platform_settings
  FOR ALL USING (key = 'referral' AND public.is_gestionnaire())
  WITH CHECK (key = 'referral' AND public.is_gestionnaire());

-- 2. Gains de parrainage
CREATE TABLE IF NOT EXISTS public.referral_rewards (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  referrer_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  referred_owner_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  property_id UUID NOT NULL REFERENCES public.properties(id) ON DELETE CASCADE,
  contract_id UUID REFERENCES public.contracts(id) ON DELETE SET NULL,
  level INTEGER NOT NULL CHECK (level IN (1, 2)),
  base_amount NUMERIC NOT NULL DEFAULT 0,
  rate_percent NUMERIC NOT NULL DEFAULT 0,
  amount NUMERIC NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'due' CHECK (status IN ('due', 'paid')),
  paid_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT TIMEZONE('utc'::text, NOW())
);
-- Un seul gain par bien et par niveau : la 1ère relocation uniquement.
CREATE UNIQUE INDEX IF NOT EXISTS idx_referral_rewards_property_level ON public.referral_rewards (property_id, level);
CREATE INDEX IF NOT EXISTS idx_referral_rewards_referrer ON public.referral_rewards (referrer_id);

ALTER TABLE public.referral_rewards ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Parrain, gestionnaire et superadmin lisent les gains" ON public.referral_rewards;
CREATE POLICY "Parrain, gestionnaire et superadmin lisent les gains" ON public.referral_rewards
  FOR SELECT USING (auth.uid() = referrer_id OR public.is_superadmin() OR public.is_gestionnaire());
DROP POLICY IF EXISTS "Gestionnaire et superadmin marquent les gains payés" ON public.referral_rewards;
CREATE POLICY "Gestionnaire et superadmin marquent les gains payés" ON public.referral_rewards
  FOR UPDATE USING (public.is_superadmin() OR public.is_gestionnaire())
  WITH CHECK (public.is_superadmin() OR public.is_gestionnaire());

-- Les gestionnaires doivent aussi voir les parrainages (suivi).
DROP POLICY IF EXISTS "Gestionnaire lit les parrainages" ON public.referrals;
CREATE POLICY "Gestionnaire lit les parrainages" ON public.referrals
  FOR SELECT USING (public.is_gestionnaire());

-- 3. Création des gains quand la commission de location est encaissée
CREATE OR REPLACE FUNCTION public.create_referral_rewards()
RETURNS TRIGGER AS $$
DECLARE
  v_p1 NUMERIC := 40;
  v_p2 NUMERIC := 20;
  v_ref1 UUID;
  v_ref2 UUID;
BEGIN
  IF NEW.commission_status <> 'paid' OR OLD.commission_status = 'paid' OR NEW.commission_amount <= 0 THEN
    RETURN NEW;
  END IF;

  SELECT COALESCE((value->>'level1_percent')::numeric, 40), COALESCE((value->>'level2_percent')::numeric, 20)
    INTO v_p1, v_p2 FROM public.platform_settings WHERE key = 'referral';

  -- Le propriétaire du bien (NEW.user_id) a-t-il un parrain ?
  SELECT referrer_id INTO v_ref1 FROM public.referrals
   WHERE referred_user_id = NEW.user_id AND status <> 'rejected' LIMIT 1;
  IF v_ref1 IS NOT NULL AND v_ref1 <> NEW.user_id THEN
    INSERT INTO public.referral_rewards (referrer_id, referred_owner_id, property_id, contract_id, level, base_amount, rate_percent, amount)
    VALUES (v_ref1, NEW.user_id, NEW.property_id, NEW.id, 1, NEW.commission_amount, v_p1, ROUND(NEW.commission_amount * v_p1 / 100))
    ON CONFLICT (property_id, level) DO NOTHING;

    -- Niveau 2 : le parrain du parrain.
    SELECT referrer_id INTO v_ref2 FROM public.referrals
     WHERE referred_user_id = v_ref1 AND status <> 'rejected' LIMIT 1;
    IF v_ref2 IS NOT NULL AND v_ref2 <> NEW.user_id AND v_ref2 <> v_ref1 THEN
      INSERT INTO public.referral_rewards (referrer_id, referred_owner_id, property_id, contract_id, level, base_amount, rate_percent, amount)
      VALUES (v_ref2, NEW.user_id, NEW.property_id, NEW.id, 2, NEW.commission_amount, v_p2, ROUND(NEW.commission_amount * v_p2 / 100))
      ON CONFLICT (property_id, level) DO NOTHING;
    END IF;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

DROP TRIGGER IF EXISTS trg_create_referral_rewards ON public.contracts;
CREATE TRIGGER trg_create_referral_rewards
  AFTER UPDATE OF commission_status ON public.contracts
  FOR EACH ROW EXECUTE FUNCTION public.create_referral_rewards();

-- 4. Suivi du parrain : filleuls (niveau 1 et 2) avec nombre de biens et loyers
CREATE OR REPLACE FUNCTION public.my_referral_summary()
RETURNS TABLE(owner_id UUID, owner_name TEXT, level INTEGER, joined_at TIMESTAMPTZ, properties_count BIGINT, monthly_rents NUMERIC)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  WITH l1 AS (
    SELECT r.referred_user_id AS uid, 1 AS lvl, r.created_at FROM public.referrals r
     WHERE r.referrer_id = auth.uid() AND r.referred_user_id IS NOT NULL AND r.status <> 'rejected'
  ), l2 AS (
    SELECT r2.referred_user_id AS uid, 2 AS lvl, r2.created_at FROM public.referrals r2
      JOIN l1 ON r2.referrer_id = l1.uid
     WHERE r2.referred_user_id IS NOT NULL AND r2.status <> 'rejected'
  ), allr AS (SELECT * FROM l1 UNION ALL SELECT * FROM l2)
  SELECT a.uid, COALESCE(NULLIF(pr.full_name, ''), 'Propriétaire'), a.lvl, a.created_at,
         COUNT(p.id), COALESCE(SUM(p.price), 0)
    FROM allr a
    JOIN public.profiles pr ON pr.id = a.uid
    LEFT JOIN public.properties p ON p.user_id = a.uid
   GROUP BY a.uid, pr.full_name, a.lvl, a.created_at
   ORDER BY a.created_at DESC
$$;
GRANT EXECUTE ON FUNCTION public.my_referral_summary() TO authenticated;
