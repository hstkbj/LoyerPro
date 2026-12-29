-- ==============================================================================
-- 0025 : Dossiers numériques « Mes biens » et « Locataires » (Piloth)
--  * identifiants uniques : BIEN #DH-0001, LOCATAIRE #DH-LOC-0001, unités DH-0001-1
--  * journal d'historique horodaté par le serveur, NON effaçable et NON modifiable
--  * documents (bucket privé « dossiers ») sans suppression
--  * dossier locataire : identité détaillée, sortie, caution, relances/communications
-- Idempotent : peut être relancée sans risque.
-- ==============================================================================

-- 1. Identifiants uniques ------------------------------------------------------
CREATE SEQUENCE IF NOT EXISTS public.dh_property_seq START 1;
CREATE SEQUENCE IF NOT EXISTS public.dh_tenant_seq START 1;

ALTER TABLE public.properties ADD COLUMN IF NOT EXISTS dh_code TEXT;
ALTER TABLE public.properties ADD COLUMN IF NOT EXISTS latitude NUMERIC;
ALTER TABLE public.properties ADD COLUMN IF NOT EXISTS longitude NUMERIC;
ALTER TABLE public.tenants ADD COLUMN IF NOT EXISTS dh_code TEXT;
ALTER TABLE public.rental_lots ADD COLUMN IF NOT EXISTS dh_code TEXT;
ALTER TABLE public.contracts ADD COLUMN IF NOT EXISTS lot_id UUID REFERENCES public.rental_lots(id) ON DELETE SET NULL;

DO $$
DECLARE r RECORD;
BEGIN
  FOR r IN SELECT id FROM public.properties WHERE dh_code IS NULL ORDER BY created_at, id LOOP
    UPDATE public.properties SET dh_code = 'DH-' || lpad(nextval('public.dh_property_seq')::text, 4, '0') WHERE id = r.id;
  END LOOP;
  FOR r IN SELECT id FROM public.tenants WHERE dh_code IS NULL ORDER BY created_at, id LOOP
    UPDATE public.tenants SET dh_code = 'DH-LOC-' || lpad(nextval('public.dh_tenant_seq')::text, 4, '0') WHERE id = r.id;
  END LOOP;
END $$;

CREATE UNIQUE INDEX IF NOT EXISTS idx_properties_dh_code ON public.properties (dh_code);
CREATE UNIQUE INDEX IF NOT EXISTS idx_tenants_dh_code ON public.tenants (dh_code);

CREATE OR REPLACE FUNCTION public.assign_dh_code() RETURNS TRIGGER AS $$
BEGIN
  IF TG_TABLE_NAME = 'properties' AND NEW.dh_code IS NULL THEN
    NEW.dh_code := 'DH-' || lpad(nextval('public.dh_property_seq')::text, 4, '0');
  ELSIF TG_TABLE_NAME = 'tenants' AND NEW.dh_code IS NULL THEN
    NEW.dh_code := 'DH-LOC-' || lpad(nextval('public.dh_tenant_seq')::text, 4, '0');
  ELSIF TG_TABLE_NAME = 'rental_lots' AND NEW.dh_code IS NULL THEN
    NEW.dh_code := (SELECT p.dh_code FROM public.properties p WHERE p.id = NEW.property_id) || '-' ||
                   ((SELECT COUNT(*) FROM public.rental_lots l WHERE l.property_id = NEW.property_id) + 1)::text;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

DROP TRIGGER IF EXISTS trg_dh_code_properties ON public.properties;
CREATE TRIGGER trg_dh_code_properties BEFORE INSERT ON public.properties FOR EACH ROW EXECUTE FUNCTION public.assign_dh_code();
DROP TRIGGER IF EXISTS trg_dh_code_tenants ON public.tenants;
CREATE TRIGGER trg_dh_code_tenants BEFORE INSERT ON public.tenants FOR EACH ROW EXECUTE FUNCTION public.assign_dh_code();
DROP TRIGGER IF EXISTS trg_dh_code_lots ON public.rental_lots;
CREATE TRIGGER trg_dh_code_lots BEFORE INSERT ON public.rental_lots FOR EACH ROW EXECUTE FUNCTION public.assign_dh_code();

-- Unités existantes : DH-0001-1, DH-0001-2…
UPDATE public.rental_lots l SET dh_code = x.code
  FROM (SELECT l2.id, p.dh_code || '-' || row_number() OVER (PARTITION BY l2.property_id ORDER BY l2.created_at, l2.id) AS code
          FROM public.rental_lots l2 JOIN public.properties p ON p.id = l2.property_id) x
 WHERE l.id = x.id AND l.dh_code IS NULL;

-- Lien contrat → unité (pour les contrats déjà créés par invitation)
UPDATE public.contracts c SET lot_id = inv.lot_id
  FROM public.tenant_join_requests r JOIN public.tenant_invitations inv ON inv.id = r.invitation_id
 WHERE r.tenant_id = c.tenant_id AND c.lot_id IS NULL AND inv.lot_id IS NOT NULL;

-- L'approbation d'une demande renseigne désormais l'unité du contrat.
CREATE OR REPLACE FUNCTION public.approve_tenant_join_request(p_request_id UUID, p_payment_day INTEGER DEFAULT NULL)
RETURNS UUID AS $$
DECLARE
  r public.tenant_join_requests%ROWTYPE;
  inv public.tenant_invitations%ROWTYPE;
  tid UUID;
  lot_day INTEGER;
BEGIN
  SELECT * INTO r FROM public.tenant_join_requests WHERE id = p_request_id AND status = 'pending' FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Cette demande n''est plus à traiter.'; END IF;
  IF NOT (auth.uid() = r.user_id OR public.is_superadmin() OR public.manages_property(r.property_id)) THEN
    RAISE EXCEPTION 'Accès refusé';
  END IF;
  SELECT * INTO inv FROM public.tenant_invitations WHERE id = r.invitation_id;
  SELECT due_day INTO lot_day FROM public.rental_lots WHERE id = inv.lot_id;

  INSERT INTO public.tenants (user_id, full_name, phone, email, profession, id_document_path, move_in_date, pay_online, created_by, status, account_id)
  VALUES (r.user_id, r.full_name, r.phone, r.email, r.profession, r.id_document_path, r.move_in_date, r.pay_online, auth.uid(), 'active', r.account_id)
  RETURNING id INTO tid;

  INSERT INTO public.contracts (user_id, property_id, tenant_id, start_date, rent_amount, deposit_amount, payment_day, status, lot_id)
  VALUES (r.user_id, r.property_id, tid, r.move_in_date, inv.rent_amount, 0, GREATEST(1, LEAST(31, COALESCE(p_payment_day, lot_day, 5))), 'active', inv.lot_id);

  UPDATE public.tenant_join_requests SET status = 'approved', tenant_id = tid, decided_at = now() WHERE id = r.id;
  RETURN tid;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

-- 2. Dossier locataire ----------------------------------------------------------
ALTER TABLE public.tenants
  ADD COLUMN IF NOT EXISTS kind TEXT NOT NULL DEFAULT 'person',
  ADD COLUMN IF NOT EXISTS details JSONB NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS exit_notice_date DATE,
  ADD COLUMN IF NOT EXISTS exit_date DATE,
  ADD COLUMN IF NOT EXISTS exit_reason TEXT,
  ADD COLUMN IF NOT EXISTS deposit_amount NUMERIC,
  ADD COLUMN IF NOT EXISTS deposit_returned NUMERIC,
  ADD COLUMN IF NOT EXISTS deposit_retained NUMERIC,
  ADD COLUMN IF NOT EXISTS deposit_note TEXT,
  ADD COLUMN IF NOT EXISTS archived_at TIMESTAMPTZ;
ALTER TABLE public.tenants DROP CONSTRAINT IF EXISTS tenants_kind_check;
ALTER TABLE public.tenants ADD CONSTRAINT tenants_kind_check CHECK (kind IN ('person', 'company'));

-- 3. Journal d'historique : horodaté par le serveur, non effaçable ---------------
CREATE TABLE IF NOT EXISTS public.activity_log (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  reference TEXT NOT NULL DEFAULT ('EV-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 10))),
  owner_id UUID NOT NULL,          -- volontairement sans clé étrangère : la trace survit à tout
  property_id UUID,
  tenant_id UUID,
  entity_type TEXT NOT NULL,
  entity_id UUID,
  action TEXT NOT NULL,            -- created | updated | deleted | note
  summary TEXT NOT NULL,
  old_values JSONB,
  new_values JSONB,
  actor_id UUID,
  actor_name TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_activity_log_property ON public.activity_log (property_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_activity_log_tenant ON public.activity_log (tenant_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_activity_log_owner ON public.activity_log (owner_id, created_at DESC);

ALTER TABLE public.activity_log ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Lecture du journal" ON public.activity_log;
CREATE POLICY "Lecture du journal" ON public.activity_log
  FOR SELECT USING (auth.uid() = owner_id OR public.is_superadmin() OR (property_id IS NOT NULL AND public.manages_property(property_id)));
-- Aucune politique INSERT / UPDATE / DELETE : seuls les déclencheurs serveur écrivent.

CREATE OR REPLACE FUNCTION public.activity_log_immutable() RETURNS TRIGGER AS $$
BEGIN
  RAISE EXCEPTION 'Le journal d''historique ne peut ni être modifié ni être effacé.';
END;
$$ LANGUAGE plpgsql;
DROP TRIGGER IF EXISTS trg_activity_log_immutable ON public.activity_log;
CREATE TRIGGER trg_activity_log_immutable BEFORE UPDATE OR DELETE ON public.activity_log
  FOR EACH ROW EXECUTE FUNCTION public.activity_log_immutable();

CREATE OR REPLACE FUNCTION public.log_activity() RETURNS TRIGGER AS $$
DECLARE
  v_new JSONB; v_old JSONB; v_row JSONB;
  v_owner UUID; v_prop UUID; v_ten UUID; v_entity UUID;
  v_diff_old JSONB := '{}'::jsonb; v_diff_new JSONB := '{}'::jsonb;
  k TEXT; v_label TEXT; v_action TEXT; v_actor TEXT;
BEGIN
  BEGIN
    v_new := CASE WHEN TG_OP = 'DELETE' THEN NULL ELSE to_jsonb(NEW) END;
    v_old := CASE WHEN TG_OP = 'INSERT' THEN NULL ELSE to_jsonb(OLD) END;
    v_row := COALESCE(v_new, v_old);
    v_entity := (v_row->>'id')::uuid;
    v_owner := COALESCE((v_row->>'user_id')::uuid, (v_row->>'owner_id')::uuid);
    IF v_owner IS NULL THEN RETURN COALESCE(NEW, OLD); END IF;
    v_prop := CASE WHEN TG_TABLE_NAME = 'properties' THEN v_entity ELSE (v_row->>'property_id')::uuid END;
    v_ten := CASE WHEN TG_TABLE_NAME = 'tenants' THEN v_entity ELSE (v_row->>'tenant_id')::uuid END;

    v_label := CASE TG_TABLE_NAME
      WHEN 'properties' THEN 'Bien' WHEN 'tenants' THEN 'Locataire' WHEN 'payments' THEN 'Paiement'
      WHEN 'contracts' THEN 'Contrat' WHEN 'interventions' THEN 'Intervention' WHEN 'expenses' THEN 'Dépense'
      WHEN 'documents' THEN 'Document' WHEN 'tenant_communications' THEN 'Relance / communication'
      WHEN 'property_inspections' THEN 'État des lieux' WHEN 'receipts' THEN 'Quittance' ELSE TG_TABLE_NAME END;

    IF TG_OP = 'UPDATE' THEN
      FOR k IN SELECT jsonb_object_keys(v_new) LOOP
        IF k NOT IN ('updated_at', 'views_count', 'access_token') AND (v_new->k) IS DISTINCT FROM (v_old->k) THEN
          v_diff_old := v_diff_old || jsonb_build_object(k, v_old->k);
          v_diff_new := v_diff_new || jsonb_build_object(k, v_new->k);
        END IF;
      END LOOP;
      IF v_diff_new = '{}'::jsonb THEN RETURN NEW; END IF;
    END IF;

    v_action := CASE TG_OP WHEN 'INSERT' THEN 'created' WHEN 'UPDATE' THEN 'updated' ELSE 'deleted' END;
    SELECT full_name INTO v_actor FROM public.profiles WHERE id = auth.uid();

    INSERT INTO public.activity_log (owner_id, property_id, tenant_id, entity_type, entity_id, action, summary, old_values, new_values, actor_id, actor_name)
    VALUES (
      v_owner, v_prop, v_ten, TG_TABLE_NAME, v_entity, v_action,
      v_label || CASE TG_OP WHEN 'INSERT' THEN ' créé(e)' WHEN 'UPDATE' THEN ' modifié(e)' ELSE ' supprimé(e)' END,
      CASE WHEN TG_OP = 'INSERT' THEN NULL WHEN TG_OP = 'UPDATE' THEN v_diff_old ELSE v_old END,
      CASE WHEN TG_OP = 'DELETE' THEN NULL WHEN TG_OP = 'UPDATE' THEN v_diff_new ELSE v_new END,
      auth.uid(), COALESCE(v_actor, CASE WHEN auth.uid() IS NULL THEN 'Système' ELSE NULL END)
    );
  EXCEPTION WHEN OTHERS THEN
    NULL; -- le journal ne doit jamais bloquer une opération métier
  END;
  RETURN COALESCE(NEW, OLD);
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

-- 4. Documents ----------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.documents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  property_id UUID REFERENCES public.properties(id) ON DELETE SET NULL,
  tenant_id UUID REFERENCES public.tenants(id) ON DELETE SET NULL,
  category TEXT NOT NULL DEFAULT 'autre',
  name TEXT NOT NULL,
  file_path TEXT NOT NULL,
  mime_type TEXT,
  size_bytes BIGINT,
  created_by UUID DEFAULT auth.uid(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_documents_property ON public.documents (property_id);
CREATE INDEX IF NOT EXISTS idx_documents_tenant ON public.documents (tenant_id);
ALTER TABLE public.documents ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Propriétaire lit ses documents" ON public.documents;
CREATE POLICY "Propriétaire lit ses documents" ON public.documents
  FOR SELECT USING (auth.uid() = user_id OR public.is_superadmin() OR (property_id IS NOT NULL AND public.manages_property(property_id)));
DROP POLICY IF EXISTS "Propriétaire ajoute ses documents" ON public.documents;
CREATE POLICY "Propriétaire ajoute ses documents" ON public.documents
  FOR INSERT WITH CHECK (auth.uid() = user_id);
-- Pas de politique UPDATE / DELETE : un document ajouté ne disparaît pas.

INSERT INTO storage.buckets (id, name, public, file_size_limit)
VALUES ('dossiers', 'dossiers', FALSE, 10485760)
ON CONFLICT (id) DO UPDATE SET public = FALSE, file_size_limit = 10485760;
DROP POLICY IF EXISTS "Dossiers : dépôt par le propriétaire" ON storage.objects;
CREATE POLICY "Dossiers : dépôt par le propriétaire" ON storage.objects
  FOR INSERT TO authenticated WITH CHECK (bucket_id = 'dossiers' AND (storage.foldername(name))[1] = auth.uid()::text);
DROP POLICY IF EXISTS "Dossiers : lecture par le propriétaire" ON storage.objects;
CREATE POLICY "Dossiers : lecture par le propriétaire" ON storage.objects
  FOR SELECT TO authenticated USING (bucket_id = 'dossiers' AND ((storage.foldername(name))[1] = auth.uid()::text OR public.is_superadmin()));

-- 5. Relances et communications (horodatées, sans suppression) ---------------------
CREATE TABLE IF NOT EXISTS public.tenant_communications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  property_id UUID REFERENCES public.properties(id) ON DELETE SET NULL,
  kind TEXT NOT NULL DEFAULT 'reminder' CHECK (kind IN ('reminder', 'formal_notice', 'promise', 'incident', 'note')),
  channel TEXT NOT NULL DEFAULT 'whatsapp' CHECK (channel IN ('sms', 'email', 'whatsapp', 'call', 'visit', 'other')),
  content TEXT NOT NULL,
  response TEXT,
  created_by UUID DEFAULT auth.uid(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_tenant_comms_tenant ON public.tenant_communications (tenant_id, created_at DESC);
ALTER TABLE public.tenant_communications ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Propriétaire lit les communications" ON public.tenant_communications;
CREATE POLICY "Propriétaire lit les communications" ON public.tenant_communications
  FOR SELECT USING (auth.uid() = user_id OR public.is_superadmin() OR (property_id IS NOT NULL AND public.manages_property(property_id)));
DROP POLICY IF EXISTS "Propriétaire ajoute une communication" ON public.tenant_communications;
CREATE POLICY "Propriétaire ajoute une communication" ON public.tenant_communications
  FOR INSERT WITH CHECK (auth.uid() = user_id);

-- 6. Déclencheurs du journal ----------------------------------------------------------
DO $$
DECLARE t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY['properties', 'tenants', 'payments', 'contracts', 'interventions', 'expenses', 'documents', 'tenant_communications', 'property_inspections', 'receipts']
  LOOP
    IF to_regclass('public.' || t) IS NOT NULL THEN
      EXECUTE format('DROP TRIGGER IF EXISTS trg_log_activity ON public.%I', t);
      EXECUTE format('CREATE TRIGGER trg_log_activity AFTER INSERT OR UPDATE OR DELETE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.log_activity()', t);
    END IF;
  END LOOP;
END $$;
