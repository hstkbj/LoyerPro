-- ==============================================================================
-- 0012 : rôle « gestionnaire » (équipe Daheemo Gestion), distinct du superadmin.
--   * un gestionnaire ne voit et ne gère QUE les biens qui lui sont confiés
--     (properties.manager_id), leurs locataires, baux et loyers ;
--   * il peut créer des biens (pour un propriétaire), valider les documents des
--     propriétaires et gérer les types de documents demandés à l'inscription ;
--   * notifications internes (table notifications) en plus du push / e-mail / SMS.
-- Idempotent.
-- ==============================================================================

-- 1. Rôle
ALTER TABLE public.profiles DROP CONSTRAINT IF EXISTS profiles_role_check;
ALTER TABLE public.profiles ADD CONSTRAINT profiles_role_check
  CHECK (role IN ('owner', 'agency', 'superadmin', 'gestionnaire'));

CREATE OR REPLACE FUNCTION public.is_gestionnaire()
RETURNS BOOLEAN AS $$
BEGIN
  RETURN EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = auth.uid() AND role = 'gestionnaire' AND is_suspended = FALSE
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER STABLE SET search_path = public;

-- 2. Attribution d'un bien à un gestionnaire
ALTER TABLE public.properties
  ADD COLUMN IF NOT EXISTS manager_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS manager_assigned_at TIMESTAMPTZ;
CREATE INDEX IF NOT EXISTS idx_properties_manager_id ON public.properties(manager_id);

ALTER TABLE public.tenants
  ADD COLUMN IF NOT EXISTS created_by UUID DEFAULT auth.uid();

CREATE OR REPLACE FUNCTION public.manages_property(pid UUID)
RETURNS BOOLEAN AS $$
BEGIN
  RETURN public.is_gestionnaire() AND EXISTS (
    SELECT 1 FROM public.properties WHERE id = pid AND manager_id = auth.uid()
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER STABLE SET search_path = public;

-- 3. Garde-fous sur management_mode / manager_id / user_id
CREATE OR REPLACE FUNCTION public.guard_management_mode()
RETURNS TRIGGER AS $$
BEGIN
  IF auth.role() IN ('authenticated', 'anon') AND NOT public.is_superadmin() THEN
    IF public.is_gestionnaire() THEN
      IF TG_OP = 'INSERT' THEN
        NEW.management_mode := 'managed';
        NEW.manager_id := auth.uid();
        NEW.manager_assigned_at := now();
      ELSE
        NEW.management_mode := OLD.management_mode;
        NEW.manager_id := OLD.manager_id;
        NEW.manager_assigned_at := OLD.manager_assigned_at;
        NEW.user_id := OLD.user_id;
      END IF;
    ELSE
      IF TG_OP = 'INSERT' THEN
        NEW.management_mode := 'pilot';
        NEW.manager_id := NULL;
        NEW.manager_assigned_at := NULL;
      ELSE
        NEW.management_mode := OLD.management_mode;
        NEW.manager_id := OLD.manager_id;
        NEW.manager_assigned_at := OLD.manager_assigned_at;
      END IF;
    END IF;
  END IF;
  -- Un bien rendu au propriétaire n'a plus de gestionnaire.
  IF NEW.management_mode = 'pilot' THEN
    NEW.manager_id := NULL;
    NEW.manager_assigned_at := NULL;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

-- La limite de biens du forfait ne s'applique pas aux biens créés par l'équipe Gestion.
CREATE OR REPLACE FUNCTION public.enforce_property_plan_limit()
RETURNS TRIGGER AS $$
DECLARE
  current_count INTEGER;
  plan_limit INTEGER;
BEGIN
  IF public.is_superadmin() OR public.is_gestionnaire() THEN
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

-- 4. Politiques RLS du gestionnaire
DROP POLICY IF EXISTS "Gestionnaire gère les biens confiés" ON public.properties;
CREATE POLICY "Gestionnaire gère les biens confiés" ON public.properties
  FOR ALL USING (public.is_gestionnaire() AND manager_id = auth.uid())
  WITH CHECK (public.is_gestionnaire() AND manager_id = auth.uid());

DROP POLICY IF EXISTS "Gestionnaire gère les locataires des biens confiés" ON public.tenants;
CREATE POLICY "Gestionnaire gère les locataires des biens confiés" ON public.tenants
  FOR ALL USING (
    public.is_gestionnaire() AND (
      created_by = auth.uid()
      OR EXISTS (SELECT 1 FROM public.contracts c WHERE c.tenant_id = tenants.id AND public.manages_property(c.property_id))
    )
  )
  WITH CHECK (
    public.is_gestionnaire()
    AND EXISTS (SELECT 1 FROM public.properties p WHERE p.user_id = tenants.user_id AND p.manager_id = auth.uid())
  );

DROP POLICY IF EXISTS "Gestionnaire gère les baux des biens confiés" ON public.contracts;
CREATE POLICY "Gestionnaire gère les baux des biens confiés" ON public.contracts
  FOR ALL USING (public.manages_property(property_id))
  WITH CHECK (
    public.manages_property(property_id)
    AND user_id = (SELECT p.user_id FROM public.properties p WHERE p.id = property_id)
  );

DROP POLICY IF EXISTS "Gestionnaire gère les loyers des biens confiés" ON public.payments;
CREATE POLICY "Gestionnaire gère les loyers des biens confiés" ON public.payments
  FOR ALL USING (public.manages_property(property_id))
  WITH CHECK (
    public.manages_property(property_id)
    AND user_id = (SELECT p.user_id FROM public.properties p WHERE p.id = property_id)
  );

-- Le gestionnaire voit les propriétaires (pour valider leurs documents), jamais le superadmin ni les autres gestionnaires.
DROP POLICY IF EXISTS "Gestionnaire consulte les propriétaires" ON public.profiles;
CREATE POLICY "Gestionnaire consulte les propriétaires" ON public.profiles
  FOR SELECT USING (public.is_gestionnaire() AND role IN ('owner', 'agency'));

DROP POLICY IF EXISTS "Gestionnaire gère les types de documents" ON public.verification_document_types;
CREATE POLICY "Gestionnaire gère les types de documents" ON public.verification_document_types
  FOR ALL USING (public.is_gestionnaire()) WITH CHECK (public.is_gestionnaire());

-- Validation d'un dossier propriétaire : seule voie d'écriture du gestionnaire sur profiles.
CREATE OR REPLACE FUNCTION public.review_owner_verification(p_user UUID, p_status TEXT, p_reason TEXT DEFAULT NULL)
RETURNS VOID AS $$
BEGIN
  IF NOT (public.is_superadmin() OR public.is_gestionnaire()) THEN
    RAISE EXCEPTION 'Accès refusé';
  END IF;
  IF p_status NOT IN ('verified', 'rejected') THEN
    RAISE EXCEPTION 'Statut invalide';
  END IF;
  UPDATE public.profiles
     SET verification_status = p_status,
         verified_at = CASE WHEN p_status = 'verified' THEN now() ELSE NULL END,
         rejection_reason = CASE WHEN p_status = 'rejected' THEN p_reason ELSE NULL END
   WHERE id = p_user AND role IN ('owner', 'agency');
  IF NOT FOUND THEN RAISE EXCEPTION 'Propriétaire introuvable'; END IF;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;
REVOKE ALL ON FUNCTION public.review_owner_verification(UUID, TEXT, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.review_owner_verification(UUID, TEXT, TEXT) TO authenticated;

-- 5. Notifications internes (lues par l'utilisateur, écrites par le serveur)
CREATE TABLE IF NOT EXISTS public.notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  body TEXT,
  url TEXT,
  read_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_notifications_user ON public.notifications(user_id, created_at DESC);
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Chacun lit ses notifications" ON public.notifications;
CREATE POLICY "Chacun lit ses notifications" ON public.notifications FOR SELECT USING (auth.uid() = user_id);
DROP POLICY IF EXISTS "Chacun marque ses notifications lues" ON public.notifications;
CREATE POLICY "Chacun marque ses notifications lues" ON public.notifications FOR UPDATE USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
DROP POLICY IF EXISTS "Chacun supprime ses notifications" ON public.notifications;
CREATE POLICY "Chacun supprime ses notifications" ON public.notifications FOR DELETE USING (auth.uid() = user_id);

-- 6. Seul le superadmin (ou le serveur) peut attribuer un rôle : un propriétaire ne peut pas se promouvoir
--    gestionnaire ni superadmin en modifiant son propre profil.
CREATE OR REPLACE FUNCTION public.prevent_self_promotion_to_superadmin()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.role() <> 'service_role' AND NOT public.is_superadmin() THEN
    IF TG_OP = 'INSERT' THEN
      IF NEW.role IN ('superadmin', 'gestionnaire') THEN NEW.role := 'owner'; END IF;
    ELSE
      NEW.role := OLD.role;
    END IF;
  END IF;
  RETURN NEW;
END;
$$;
