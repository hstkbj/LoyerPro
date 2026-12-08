-- Gestionnaire : demandes entrantes et gestion complète du portefeuille.

-- Le portefeuille appartient à Daheemo : tous les gestionnaires actifs partagent
-- les biens dont le mode est « managed », sans attribution par compte.
CREATE OR REPLACE FUNCTION public.manages_property(pid UUID)
RETURNS BOOLEAN AS $$
BEGIN
  RETURN public.is_gestionnaire() AND EXISTS (
    SELECT 1 FROM public.properties
    WHERE id = pid AND management_mode = 'managed'
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER STABLE SET search_path = public;

DROP POLICY IF EXISTS "Gestionnaire gère les biens confiés" ON public.properties;
CREATE POLICY "Gestionnaire gère les biens confiés" ON public.properties
  FOR ALL USING (public.is_gestionnaire() AND management_mode = 'managed')
  WITH CHECK (public.is_gestionnaire() AND management_mode = 'managed');

-- Toutes les demandes restent visibles par l'ensemble des gestionnaires, quel que soit leur statut.
DROP POLICY IF EXISTS "Gestionnaire consulte les demandes publiques à traiter" ON public.management_requests;
DROP POLICY IF EXISTS "Gestionnaire consulte toutes les demandes publiques" ON public.management_requests;
CREATE POLICY "Gestionnaire consulte toutes les demandes publiques"
  ON public.management_requests FOR SELECT
  USING (public.is_gestionnaire());

DROP POLICY IF EXISTS "Gestionnaire consulte les demandes de passage en gestion" ON public.property_management_requests;
DROP POLICY IF EXISTS "Gestionnaire consulte toutes les demandes de passage en gestion" ON public.property_management_requests;
CREATE POLICY "Gestionnaire consulte toutes les demandes de passage en gestion"
  ON public.property_management_requests FOR SELECT
  USING (public.is_gestionnaire() AND direction = 'to_managed');

-- Les biens liés aux demandes restent consultables pour que tous les gestionnaires
-- puissent suivre leur état, même après acceptation ou refus.
DROP POLICY IF EXISTS "Gestionnaire consulte les biens en attente de gestion" ON public.properties;
DROP POLICY IF EXISTS "Gestionnaire consulte les biens associés aux demandes" ON public.properties;
CREATE POLICY "Gestionnaire consulte les biens associés aux demandes"
  ON public.properties FOR SELECT
  USING (
    public.is_gestionnaire()
    AND EXISTS (
      SELECT 1 FROM public.property_management_requests r
      WHERE r.property_id = properties.id
        AND r.direction = 'to_managed'
    )
  );

-- Les gestionnaires gèrent les biens pour l'entreprise, jamais en leur nom personnel.
CREATE OR REPLACE FUNCTION public.guard_management_mode()
RETURNS TRIGGER AS $$
BEGIN
  IF auth.role() IN ('authenticated', 'anon') AND NOT public.is_superadmin() THEN
    IF public.is_gestionnaire() THEN
      IF TG_OP = 'INSERT' THEN
        IF NEW.user_id IS NULL OR NOT EXISTS (
          SELECT 1 FROM public.properties p
          WHERE p.user_id = NEW.user_id AND p.management_mode = 'managed'
        ) THEN
          RAISE EXCEPTION 'Vous ne pouvez créer un bien que pour un propriétaire déjà confié à Daheemo Gestion.';
        END IF;
        NEW.management_mode := 'managed';
        NEW.manager_id := NULL;
        NEW.manager_assigned_at := now();
      ELSIF NEW.management_mode = 'managed'
        AND EXISTS (
          SELECT 1 FROM public.property_management_requests r
          WHERE r.property_id = OLD.id
            AND r.direction = 'to_managed'
            AND r.status = 'pending'
        )
      THEN
        NEW.manager_id := NULL;
        NEW.manager_assigned_at := COALESCE(NEW.manager_assigned_at, now());
      ELSE
        NEW.management_mode := OLD.management_mode;
        NEW.manager_id := NULL;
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
        NEW.manager_id := NULL;
        NEW.manager_assigned_at := OLD.manager_assigned_at;
      END IF;
    END IF;
  END IF;
  IF NEW.management_mode = 'pilot' THEN
    NEW.manager_id := NULL;
    NEW.manager_assigned_at := NULL;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

-- Nettoie l'ancienne attribution individuelle : ces biens sont désormais partagés par Daheemo.
UPDATE public.properties
   SET manager_id = NULL
 WHERE management_mode = 'managed'
   AND manager_id IS NOT NULL;

-- Une demande de propriétaire connectée est acceptée une seule fois, puis visible par tous.
CREATE OR REPLACE FUNCTION public.accept_property_management_request(p_request_id UUID)
RETURNS UUID AS $$
DECLARE
  v_property_id UUID;
  v_owner_id UUID;
  v_title TEXT;
BEGIN
  IF NOT public.is_gestionnaire() THEN
    RAISE EXCEPTION 'Accès réservé aux gestionnaires.';
  END IF;

  SELECT r.property_id, r.user_id, p.title
    INTO v_property_id, v_owner_id, v_title
    FROM public.property_management_requests r
    JOIN public.properties p ON p.id = r.property_id
   WHERE r.id = p_request_id
     AND r.direction = 'to_managed'
     AND r.status = 'pending'
   FOR UPDATE OF r;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Cette demande n’est plus disponible.';
  END IF;

  UPDATE public.properties
     SET management_mode = 'managed',
         manager_id = NULL,
         manager_assigned_at = now()
   WHERE id = v_property_id
     AND management_mode <> 'managed';

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Ce bien est déjà en gestion.';
  END IF;

  UPDATE public.property_management_requests
     SET status = 'approved', decided_at = now()
   WHERE id = p_request_id AND status = 'pending';

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Cette demande n’est plus disponible.';
  END IF;

  INSERT INTO public.notifications (user_id, title, body, url)
  VALUES (
    v_owner_id,
    'Votre demande de gestion a été acceptée',
    format('Un gestionnaire prend en charge « %s ».', v_title),
    '/dashboard/services'
  );

  RETURN v_property_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

REVOKE ALL ON FUNCTION public.accept_property_management_request(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.accept_property_management_request(UUID) TO authenticated;

-- Une demande publique ne contient pas encore de compte ni de bien créé dans le portefeuille.
-- Son statut est partagé : elle n'est jamais attribuée individuellement à un gestionnaire.
CREATE OR REPLACE FUNCTION public.accept_public_management_request(p_request_id UUID)
RETURNS UUID AS $$
DECLARE
  v_owner_id UUID;
  v_name TEXT;
  v_id UUID;
BEGIN
  IF NOT public.is_gestionnaire() THEN
    RAISE EXCEPTION 'Accès réservé aux gestionnaires.';
  END IF;

  UPDATE public.management_requests
     SET status = 'contacted'
   WHERE id = p_request_id
     AND status = 'new'
  RETURNING user_id, full_name, id INTO v_owner_id, v_name, v_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Cette demande a déjà été prise en charge ou n’est plus disponible.';
  END IF;

  IF v_owner_id IS NOT NULL THEN
    INSERT INTO public.notifications (user_id, title, body, url)
    VALUES (
      v_owner_id,
      'Votre demande de gestion est prise en charge',
      format('Un gestionnaire Daheemo va vous contacter au sujet de votre bien, %s.', v_name),
      '/dashboard/services'
    );
  END IF;

  RETURN v_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

REVOKE ALL ON FUNCTION public.accept_public_management_request(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.accept_public_management_request(UUID) TO authenticated;

-- Les gestionnaires sont avertis dans l’application dès l’arrivée d’une demande.
CREATE OR REPLACE FUNCTION public.notify_gestionnaires_management_request()
RETURNS TRIGGER AS $$
DECLARE
  v_title TEXT;
  v_body TEXT;
BEGIN
  IF TG_TABLE_NAME = 'property_management_requests' THEN
    IF NEW.direction <> 'to_managed' OR NEW.status <> 'pending' THEN
      RETURN NEW;
    END IF;
    SELECT title INTO v_title FROM public.properties WHERE id = NEW.property_id;
    v_body := format('Une demande de prise en charge concerne « %s ».', COALESCE(v_title, 'un bien'));
  ELSE
    v_body := format('Nouvelle demande de gestion de %s, à %s.', NEW.full_name, COALESCE(NEW.city, 'ville non précisée'));
  END IF;

  INSERT INTO public.notifications (user_id, title, body, url)
  SELECT id, 'Nouvelle demande de gestion', v_body, '/gestion/requests'
    FROM public.profiles
   WHERE role = 'gestionnaire' AND COALESCE(is_suspended, FALSE) = FALSE;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

DROP TRIGGER IF EXISTS trg_notify_gestionnaires_property_request ON public.property_management_requests;
CREATE TRIGGER trg_notify_gestionnaires_property_request
  AFTER INSERT ON public.property_management_requests
  FOR EACH ROW EXECUTE FUNCTION public.notify_gestionnaires_management_request();

DROP TRIGGER IF EXISTS trg_notify_gestionnaires_public_request ON public.management_requests;
CREATE TRIGGER trg_notify_gestionnaires_public_request
  AFTER INSERT ON public.management_requests
  FOR EACH ROW EXECUTE FUNCTION public.notify_gestionnaires_management_request();

-- Associe les opérations créées par un gestionnaire au véritable propriétaire du bien.
CREATE OR REPLACE FUNCTION public.set_managed_record_owner()
RETURNS TRIGGER AS $$
DECLARE
  v_owner_id UUID;
BEGIN
  IF public.is_gestionnaire() AND NEW.property_id IS NOT NULL THEN
    SELECT user_id INTO v_owner_id
      FROM public.properties
     WHERE id = NEW.property_id AND public.manages_property(id);
    IF v_owner_id IS NULL THEN
      RAISE EXCEPTION 'Ce bien ne fait pas partie de votre portefeuille.';
    END IF;
    NEW.user_id := v_owner_id;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

DROP TRIGGER IF EXISTS trg_manager_owner_contracts ON public.contracts;
CREATE TRIGGER trg_manager_owner_contracts BEFORE INSERT OR UPDATE ON public.contracts
  FOR EACH ROW EXECUTE FUNCTION public.set_managed_record_owner();
DROP TRIGGER IF EXISTS trg_manager_owner_payments ON public.payments;
CREATE TRIGGER trg_manager_owner_payments BEFORE INSERT OR UPDATE ON public.payments
  FOR EACH ROW EXECUTE FUNCTION public.set_managed_record_owner();
DROP TRIGGER IF EXISTS trg_manager_owner_expenses ON public.expenses;
CREATE TRIGGER trg_manager_owner_expenses BEFORE INSERT OR UPDATE ON public.expenses
  FOR EACH ROW EXECUTE FUNCTION public.set_managed_record_owner();
DROP TRIGGER IF EXISTS trg_manager_owner_inspections ON public.property_inspections;
CREATE TRIGGER trg_manager_owner_inspections BEFORE INSERT OR UPDATE ON public.property_inspections
  FOR EACH ROW EXECUTE FUNCTION public.set_managed_record_owner();
DROP TRIGGER IF EXISTS trg_manager_owner_interventions ON public.interventions;
CREATE TRIGGER trg_manager_owner_interventions BEFORE INSERT OR UPDATE ON public.interventions
  FOR EACH ROW EXECUTE FUNCTION public.set_managed_record_owner();
DROP TRIGGER IF EXISTS trg_manager_owner_meters ON public.meters;
CREATE TRIGGER trg_manager_owner_meters BEFORE INSERT OR UPDATE ON public.meters
  FOR EACH ROW EXECUTE FUNCTION public.set_managed_record_owner();

CREATE OR REPLACE FUNCTION public.set_managed_reading_owner()
RETURNS TRIGGER AS $$
DECLARE
  v_owner_id UUID;
BEGIN
  IF public.is_gestionnaire() THEN
    SELECT m.user_id INTO v_owner_id
      FROM public.meters m
      JOIN public.properties p ON p.id = m.property_id
     WHERE m.id = NEW.meter_id AND public.manages_property(p.id);
    IF v_owner_id IS NULL THEN
      RAISE EXCEPTION 'Ce compteur ne fait pas partie de votre portefeuille.';
    END IF;
    NEW.user_id := v_owner_id;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

DROP TRIGGER IF EXISTS trg_manager_owner_meter_readings ON public.meter_readings;
CREATE TRIGGER trg_manager_owner_meter_readings BEFORE INSERT OR UPDATE ON public.meter_readings
  FOR EACH ROW EXECUTE FUNCTION public.set_managed_reading_owner();

CREATE OR REPLACE FUNCTION public.set_managed_reminder_owner()
RETURNS TRIGGER AS $$
DECLARE
  v_owner_id UUID;
BEGIN
  IF public.is_gestionnaire() AND NEW.contract_id IS NOT NULL THEN
    SELECT c.user_id INTO v_owner_id
      FROM public.contracts c
      JOIN public.properties p ON p.id = c.property_id
     WHERE c.id = NEW.contract_id AND public.manages_property(p.id);
    IF v_owner_id IS NULL THEN
      RAISE EXCEPTION 'Ce contrat ne fait pas partie de votre portefeuille.';
    END IF;
    NEW.user_id := v_owner_id;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

DROP TRIGGER IF EXISTS trg_manager_owner_payment_reminders ON public.payment_reminders;
CREATE TRIGGER trg_manager_owner_payment_reminders BEFORE INSERT OR UPDATE ON public.payment_reminders
  FOR EACH ROW EXECUTE FUNCTION public.set_managed_reminder_owner();

-- Gestion locative de tous les éléments rattachés aux biens confiés.
DROP POLICY IF EXISTS "Gestionnaire gère les dépenses des biens confiés" ON public.expenses;
CREATE POLICY "Gestionnaire gère les dépenses des biens confiés" ON public.expenses
  FOR ALL USING (public.manages_property(property_id))
  WITH CHECK (
    public.manages_property(property_id)
    AND user_id = (SELECT p.user_id FROM public.properties p WHERE p.id = property_id)
  );

DROP POLICY IF EXISTS "Gestionnaire gère les locataires des biens confiés" ON public.tenants;
CREATE POLICY "Gestionnaire gère les locataires des biens confiés" ON public.tenants
  FOR ALL USING (
    public.is_gestionnaire() AND (
      created_by = auth.uid()
      OR EXISTS (
        SELECT 1 FROM public.contracts c
        WHERE c.tenant_id = tenants.id AND public.manages_property(c.property_id)
      )
    )
  )
  WITH CHECK (
    public.is_gestionnaire()
    AND EXISTS (
      SELECT 1 FROM public.properties p
      WHERE p.user_id = tenants.user_id AND p.management_mode = 'managed'
    )
  );

DROP POLICY IF EXISTS "Gestionnaire gère les états des lieux confiés" ON public.property_inspections;
CREATE POLICY "Gestionnaire gère les états des lieux confiés" ON public.property_inspections
  FOR ALL USING (public.manages_property(property_id))
  WITH CHECK (
    public.manages_property(property_id)
    AND user_id = (SELECT p.user_id FROM public.properties p WHERE p.id = property_id)
  );

DROP POLICY IF EXISTS "Gestionnaire gère les interventions confiées" ON public.interventions;
CREATE POLICY "Gestionnaire gère les interventions confiées" ON public.interventions
  FOR ALL USING (public.manages_property(property_id))
  WITH CHECK (
    public.manages_property(property_id)
    AND user_id = (SELECT p.user_id FROM public.properties p WHERE p.id = property_id)
  );

DROP POLICY IF EXISTS "Gestionnaire gère les compteurs confiés" ON public.meters;
CREATE POLICY "Gestionnaire gère les compteurs confiés" ON public.meters
  FOR ALL USING (public.manages_property(property_id))
  WITH CHECK (
    public.manages_property(property_id)
    AND user_id = (SELECT p.user_id FROM public.properties p WHERE p.id = property_id)
  );

DROP POLICY IF EXISTS "Gestionnaire gère les relevés des compteurs confiés" ON public.meter_readings;
CREATE POLICY "Gestionnaire gère les relevés des compteurs confiés" ON public.meter_readings
  FOR ALL USING (
    public.is_gestionnaire()
    AND EXISTS (
      SELECT 1 FROM public.meters m
      WHERE m.id = meter_id AND public.manages_property(m.property_id)
    )
  )
  WITH CHECK (
    public.is_gestionnaire()
    AND EXISTS (
      SELECT 1 FROM public.meters m
      WHERE m.id = meter_id AND public.manages_property(m.property_id)
    )
  );

DROP POLICY IF EXISTS "Gestionnaire gère les rappels des biens confiés" ON public.payment_reminders;
CREATE POLICY "Gestionnaire gère les rappels des biens confiés" ON public.payment_reminders
  FOR ALL USING (
    public.is_gestionnaire()
    AND contract_id IS NOT NULL
    AND EXISTS (
      SELECT 1 FROM public.contracts c
      WHERE c.id = contract_id AND public.manages_property(c.property_id)
    )
  )
  WITH CHECK (
    public.is_gestionnaire()
    AND contract_id IS NOT NULL
    AND EXISTS (
      SELECT 1 FROM public.contracts c
      WHERE c.id = payment_reminders.contract_id
        AND public.manages_property(c.property_id)
        AND payment_reminders.user_id = c.user_id
    )
  );

DROP POLICY IF EXISTS "Gestionnaire traite les visites des biens confiés" ON public.visits;
CREATE POLICY "Gestionnaire traite les visites des biens confiés" ON public.visits
  FOR ALL USING (public.manages_property(property_id))
  WITH CHECK (
    public.manages_property(property_id)
    AND owner_id = (SELECT p.user_id FROM public.properties p WHERE p.id = property_id)
  );

DROP POLICY IF EXISTS "Gestionnaire traite les renseignements des biens confiés" ON public.inquiries;
CREATE POLICY "Gestionnaire traite les renseignements des biens confiés" ON public.inquiries
  FOR ALL USING (public.manages_property(property_id))
  WITH CHECK (
    public.manages_property(property_id)
    AND owner_id = (SELECT p.user_id FROM public.properties p WHERE p.id = property_id)
  );

DROP POLICY IF EXISTS "Gestionnaire traite les candidatures des biens confiés" ON public.property_applications;
CREATE POLICY "Gestionnaire traite les candidatures des biens confiés" ON public.property_applications
  FOR ALL USING (public.manages_property(property_id))
  WITH CHECK (
    public.manages_property(property_id)
    AND owner_id = (SELECT p.user_id FROM public.properties p WHERE p.id = property_id)
  );

-- Limite la consultation des profils propriétaires au portefeuille et aux demandes à traiter.
DROP POLICY IF EXISTS "Gestionnaire consulte les propriétaires" ON public.profiles;
CREATE POLICY "Gestionnaire consulte les propriétaires" ON public.profiles
  FOR SELECT USING (
    public.is_gestionnaire()
    AND role IN ('owner', 'agency')
    AND (
      EXISTS (
        SELECT 1 FROM public.properties p
        WHERE p.user_id = profiles.id AND p.management_mode = 'managed'
      )
      OR EXISTS (
        SELECT 1 FROM public.property_management_requests r
        WHERE r.user_id = profiles.id
          AND r.direction = 'to_managed'
      )
    )
  );

-- Un gestionnaire ne peut valider que les propriétaires de biens qui lui sont confiés.
CREATE OR REPLACE FUNCTION public.review_owner_verification(p_user UUID, p_status TEXT, p_reason TEXT DEFAULT NULL)
RETURNS VOID AS $$
BEGIN
  IF public.is_superadmin() THEN
    NULL;
  ELSIF NOT (
    public.is_gestionnaire()
    AND EXISTS (
      SELECT 1 FROM public.properties p
      WHERE p.user_id = p_user AND p.management_mode = 'managed'
    )
  ) THEN
    RAISE EXCEPTION 'Accès refusé';
  END IF;

  IF p_status IS NULL OR p_status NOT IN ('verified', 'rejected') THEN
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
