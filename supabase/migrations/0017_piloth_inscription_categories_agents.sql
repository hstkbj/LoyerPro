-- ==============================================================================
-- 0017 : Piloth (inscription du propriétaire, catégories de logements) + espace agent immobilier
--   1. Rôle « agent » (distinct de propriétaire, gestionnaire, superadmin)
--   2. Champs de profil : photo, zone d'intervention, quartier, réponses de l'inscription Piloth
--   3. Catégories de logements (rental_lots) + lien d'invitation créé automatiquement pour chacune
--   4. Commissions des agents + demandes de retrait
-- Idempotent.
-- ==============================================================================

-- 1. Rôle agent ----------------------------------------------------------------------------------
ALTER TABLE public.profiles DROP CONSTRAINT IF EXISTS profiles_role_check;
ALTER TABLE public.profiles ADD CONSTRAINT profiles_role_check
  CHECK (role IN ('owner', 'agency', 'superadmin', 'gestionnaire', 'agent'));

CREATE OR REPLACE FUNCTION public.is_agent()
RETURNS BOOLEAN AS $$
  SELECT EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND role = 'agent' AND NOT COALESCE(is_suspended, FALSE));
$$ LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public;

-- Seul le serveur / le superadmin attribue un rôle : une inscription directe ne peut pas devenir agent.
CREATE OR REPLACE FUNCTION public.prevent_self_promotion_to_superadmin()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.role() <> 'service_role' AND NOT public.is_superadmin() THEN
    IF TG_OP = 'INSERT' THEN
      IF NEW.role IN ('superadmin', 'gestionnaire', 'agent') THEN NEW.role := 'owner'; END IF;
    ELSE
      NEW.role := OLD.role;
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

-- Les agents publient autant d'annonces qu'ils veulent : la limite du forfait ne s'applique qu'aux propriétaires.
CREATE OR REPLACE FUNCTION public.enforce_property_plan_limit()
RETURNS TRIGGER AS $$
DECLARE
  current_count INTEGER;
  plan_limit INTEGER;
BEGIN
  IF public.is_superadmin() THEN
    RETURN NEW;
  END IF;
  IF EXISTS (SELECT 1 FROM public.profiles WHERE id = NEW.user_id AND role = 'agent') THEN
    RETURN NEW;
  END IF;

  SELECT COALESCE(sp.max_properties, 2) INTO plan_limit
  FROM public.subscriptions s
  JOIN public.subscription_plans sp ON sp.id = s.plan_id
  WHERE s.user_id = NEW.user_id AND s.status = 'active'
  ORDER BY s.created_at DESC
  LIMIT 1;

  IF plan_limit IS NULL THEN
    plan_limit := 2;
  END IF;

  SELECT COUNT(*) INTO current_count FROM public.properties WHERE user_id = NEW.user_id;

  IF current_count >= plan_limit THEN
    RAISE EXCEPTION 'Limite de votre plan atteinte (% biens maximum). Passez à un plan supérieur pour ajouter plus de biens.', plan_limit;
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 2. Champs de profil ----------------------------------------------------------------------------
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS avatar_url TEXT,
  ADD COLUMN IF NOT EXISTS neighborhood TEXT,
  ADD COLUMN IF NOT EXISTS intervention_zone TEXT,
  ADD COLUMN IF NOT EXISTS agent_property_types TEXT[] NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS onboarding JSONB NOT NULL DEFAULT '{}'::jsonb;

-- Occupation du bien (« 9 logements occupés sur 10 »)
ALTER TABLE public.properties
  ADD COLUMN IF NOT EXISTS total_units INTEGER,
  ADD COLUMN IF NOT EXISTS occupied_units INTEGER;

-- 3. Catégories de logements ---------------------------------------------------------------------
ALTER TABLE public.rental_lots
  ADD COLUMN IF NOT EXISTS kind TEXT,
  ADD COLUMN IF NOT EXISTS rooms INTEGER,
  ADD COLUMN IF NOT EXISTS charges_amount NUMERIC NOT NULL DEFAULT 0 CHECK (charges_amount >= 0),
  ADD COLUMN IF NOT EXISTS position INTEGER NOT NULL DEFAULT 0;

CREATE UNIQUE INDEX IF NOT EXISTS idx_tenant_invitations_lot ON public.tenant_invitations(lot_id) WHERE lot_id IS NOT NULL;

-- Chaque catégorie reçoit son lien d'invitation unique (capacité = nombre de logements, loyer = loyer + charges).
CREATE OR REPLACE FUNCTION public.sync_lot_invitation()
RETURNS trigger AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    INSERT INTO public.tenant_invitations (user_id, property_id, lot_id, label, rent_amount, capacity, expires_at, created_by)
    VALUES (NEW.user_id, NEW.property_id, NEW.id, NEW.label, NEW.rent_amount + NEW.charges_amount, NEW.unit_count, now() + interval '1 year', auth.uid());
  ELSE
    UPDATE public.tenant_invitations
       SET label = NEW.label, rent_amount = NEW.rent_amount + NEW.charges_amount, capacity = NEW.unit_count
     WHERE lot_id = NEW.id;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

DROP TRIGGER IF EXISTS trg_sync_lot_invitation ON public.rental_lots;
CREATE TRIGGER trg_sync_lot_invitation
  AFTER INSERT OR UPDATE OF label, rent_amount, charges_amount, unit_count ON public.rental_lots
  FOR EACH ROW EXECUTE FUNCTION public.sync_lot_invitation();

-- 4. Commissions et retraits des agents -----------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.agent_commissions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  agent_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  property_id UUID REFERENCES public.properties(id) ON DELETE SET NULL,
  label TEXT NOT NULL,
  amount NUMERIC NOT NULL CHECK (amount > 0),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'validated', 'rejected')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  validated_at TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS idx_agent_commissions_agent ON public.agent_commissions(agent_id, created_at DESC);
ALTER TABLE public.agent_commissions ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Agent lit ses commissions" ON public.agent_commissions;
CREATE POLICY "Agent lit ses commissions" ON public.agent_commissions FOR SELECT USING (auth.uid() = agent_id OR public.is_superadmin());
DROP POLICY IF EXISTS "Agent déclare une commission" ON public.agent_commissions;
CREATE POLICY "Agent déclare une commission" ON public.agent_commissions FOR INSERT
  WITH CHECK (auth.uid() = agent_id AND status = 'pending' AND public.is_agent());
DROP POLICY IF EXISTS "Agent retire une déclaration en attente" ON public.agent_commissions;
CREATE POLICY "Agent retire une déclaration en attente" ON public.agent_commissions FOR DELETE
  USING ((auth.uid() = agent_id AND status = 'pending') OR public.is_superadmin());
DROP POLICY IF EXISTS "Superadmin traite les commissions" ON public.agent_commissions;
CREATE POLICY "Superadmin traite les commissions" ON public.agent_commissions FOR UPDATE
  USING (public.is_superadmin()) WITH CHECK (public.is_superadmin());

CREATE TABLE IF NOT EXISTS public.agent_payout_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  agent_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  amount NUMERIC NOT NULL CHECK (amount > 0),
  method TEXT NOT NULL DEFAULT 'momo',
  phone TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'paid', 'rejected')),
  note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  processed_at TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS idx_agent_payouts_agent ON public.agent_payout_requests(agent_id, created_at DESC);
ALTER TABLE public.agent_payout_requests ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Agent lit ses retraits" ON public.agent_payout_requests;
CREATE POLICY "Agent lit ses retraits" ON public.agent_payout_requests FOR SELECT USING (auth.uid() = agent_id OR public.is_superadmin());
DROP POLICY IF EXISTS "Superadmin traite les retraits" ON public.agent_payout_requests;
CREATE POLICY "Superadmin traite les retraits" ON public.agent_payout_requests FOR UPDATE
  USING (public.is_superadmin()) WITH CHECK (public.is_superadmin());
-- Aucune insertion directe : un retrait passe par request_agent_payout (solde vérifié).

-- Solde disponible = commissions validées − retraits payés ou en attente.
CREATE OR REPLACE FUNCTION public.agent_balance(p_agent UUID DEFAULT NULL)
RETURNS NUMERIC AS $$
DECLARE
  a UUID := COALESCE(p_agent, auth.uid());
  earned NUMERIC;
  taken NUMERIC;
BEGIN
  IF a IS DISTINCT FROM auth.uid() AND NOT public.is_superadmin() THEN RAISE EXCEPTION 'Accès refusé'; END IF;
  SELECT COALESCE(SUM(amount), 0) INTO earned FROM public.agent_commissions WHERE agent_id = a AND status = 'validated';
  SELECT COALESCE(SUM(amount), 0) INTO taken FROM public.agent_payout_requests WHERE agent_id = a AND status IN ('pending', 'paid');
  RETURN earned - taken;
END;
$$ LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public;
REVOKE ALL ON FUNCTION public.agent_balance(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.agent_balance(UUID) TO authenticated;

CREATE OR REPLACE FUNCTION public.request_agent_payout(p_amount NUMERIC, p_method TEXT, p_phone TEXT)
RETURNS UUID AS $$
DECLARE
  rid UUID;
BEGIN
  IF NOT public.is_agent() THEN RAISE EXCEPTION 'Accès refusé'; END IF;
  IF p_amount IS NULL OR p_amount <= 0 THEN RAISE EXCEPTION 'Montant invalide'; END IF;
  IF length(trim(COALESCE(p_phone, ''))) < 8 THEN RAISE EXCEPTION 'Numéro de retrait invalide'; END IF;
  -- Verrou par agent : deux demandes simultanées ne dépassent pas le solde.
  PERFORM pg_advisory_xact_lock(hashtext(auth.uid()::text));
  IF p_amount > public.agent_balance(auth.uid()) THEN RAISE EXCEPTION 'Le montant dépasse votre solde disponible.'; END IF;
  INSERT INTO public.agent_payout_requests (agent_id, amount, method, phone)
  VALUES (auth.uid(), p_amount, COALESCE(NULLIF(p_method, ''), 'momo'), left(trim(p_phone), 30))
  RETURNING id INTO rid;
  RETURN rid;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;
REVOKE ALL ON FUNCTION public.request_agent_payout(NUMERIC, TEXT, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.request_agent_payout(NUMERIC, TEXT, TEXT) TO authenticated;
