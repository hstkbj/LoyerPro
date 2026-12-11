-- ==============================================================================
-- 0016 : Daheemo Piloth
--   1. Invitation du locataire par lien unique (sans création de compte)
--      + dossiers (lots) par bien, demandes d'adhésion à valider
--   2. Paiement en un clic (loyer, électricité, eau, autre) + quittances automatiques
--   3. Espace locataire sans compte : lien secret vers ses quittances / son paiement
--   4. Rappels de loyer : 3 avant et 3 après l'échéance, avec lien de paiement en ligne
-- Idempotent.
-- ==============================================================================

-- 1. Locataires : lien secret, paiement en ligne, pièce d'identité, date d'entrée --------------
ALTER TABLE public.tenants
  ADD COLUMN IF NOT EXISTS access_token TEXT,
  ADD COLUMN IF NOT EXISTS pay_online BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS id_document_path TEXT,
  ADD COLUMN IF NOT EXISTS move_in_date DATE;
UPDATE public.tenants SET access_token = replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '') WHERE access_token IS NULL;
ALTER TABLE public.tenants ALTER COLUMN access_token SET DEFAULT (replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', ''));
ALTER TABLE public.tenants ALTER COLUMN access_token SET NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS idx_tenants_access_token ON public.tenants(access_token);

-- Un locataire ne doit jamais pouvoir modifier son jeton via l'API : seul le serveur le lit.
-- (les propriétaires y accèdent par leurs politiques existantes, comme pour le reste de la fiche)

-- 2. Dossiers (lots) : « Appartement 1 chambre 1 salon · 50 000 F × 4 » ---------------------------
CREATE TABLE IF NOT EXISTS public.rental_lots (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  property_id UUID NOT NULL REFERENCES public.properties(id) ON DELETE CASCADE,
  label TEXT NOT NULL,
  rent_amount NUMERIC NOT NULL CHECK (rent_amount >= 0),
  unit_count INTEGER NOT NULL DEFAULT 1 CHECK (unit_count BETWEEN 1 AND 200),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_rental_lots_property ON public.rental_lots(property_id);
ALTER TABLE public.rental_lots ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Propriétaire gère ses dossiers" ON public.rental_lots;
CREATE POLICY "Propriétaire gère ses dossiers" ON public.rental_lots
  FOR ALL USING (auth.uid() = user_id OR public.is_superadmin())
  WITH CHECK ((auth.uid() = user_id AND EXISTS (SELECT 1 FROM public.properties p WHERE p.id = property_id AND p.user_id = auth.uid())) OR public.is_superadmin());
DROP POLICY IF EXISTS "Gestionnaire gère les dossiers confiés" ON public.rental_lots;
CREATE POLICY "Gestionnaire gère les dossiers confiés" ON public.rental_lots
  FOR ALL USING (public.manages_property(property_id))
  WITH CHECK (public.manages_property(property_id) AND user_id = (SELECT p.user_id FROM public.properties p WHERE p.id = property_id));

-- 3. Invitations (un lien par dossier) ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.tenant_invitations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  token TEXT NOT NULL UNIQUE DEFAULT (replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '')),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  property_id UUID NOT NULL REFERENCES public.properties(id) ON DELETE CASCADE,
  lot_id UUID REFERENCES public.rental_lots(id) ON DELETE SET NULL,
  label TEXT NOT NULL,
  rent_amount NUMERIC NOT NULL CHECK (rent_amount >= 0),
  capacity INTEGER NOT NULL DEFAULT 1 CHECK (capacity BETWEEN 1 AND 200),
  expires_at TIMESTAMPTZ NOT NULL DEFAULT (now() + interval '60 days'),
  active BOOLEAN NOT NULL DEFAULT TRUE,
  created_by UUID DEFAULT auth.uid(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_tenant_invitations_property ON public.tenant_invitations(property_id);
ALTER TABLE public.tenant_invitations ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Propriétaire gère ses invitations" ON public.tenant_invitations;
CREATE POLICY "Propriétaire gère ses invitations" ON public.tenant_invitations
  FOR ALL USING (auth.uid() = user_id OR public.is_superadmin())
  WITH CHECK ((auth.uid() = user_id AND EXISTS (SELECT 1 FROM public.properties p WHERE p.id = property_id AND p.user_id = auth.uid())) OR public.is_superadmin());
DROP POLICY IF EXISTS "Gestionnaire gère les invitations confiées" ON public.tenant_invitations;
CREATE POLICY "Gestionnaire gère les invitations confiées" ON public.tenant_invitations
  FOR ALL USING (public.manages_property(property_id))
  WITH CHECK (public.manages_property(property_id) AND user_id = (SELECT p.user_id FROM public.properties p WHERE p.id = property_id));

-- 4. Demandes d'adhésion envoyées par les locataires via le lien --------------------------------
CREATE TABLE IF NOT EXISTS public.tenant_join_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  invitation_id UUID NOT NULL REFERENCES public.tenant_invitations(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  property_id UUID NOT NULL REFERENCES public.properties(id) ON DELETE CASCADE,
  full_name TEXT NOT NULL,
  phone TEXT NOT NULL,
  email TEXT,
  profession TEXT,
  move_in_date DATE NOT NULL,
  pay_online BOOLEAN NOT NULL DEFAULT FALSE,
  id_document_path TEXT,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  reject_reason TEXT,
  tenant_id UUID REFERENCES public.tenants(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  decided_at TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS idx_join_requests_invitation ON public.tenant_join_requests(invitation_id, status);
CREATE INDEX IF NOT EXISTS idx_join_requests_owner ON public.tenant_join_requests(user_id, status);
ALTER TABLE public.tenant_join_requests ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Propriétaire lit les demandes d'adhésion" ON public.tenant_join_requests;
CREATE POLICY "Propriétaire lit les demandes d'adhésion" ON public.tenant_join_requests
  FOR SELECT USING (auth.uid() = user_id OR public.is_superadmin() OR public.manages_property(property_id));
DROP POLICY IF EXISTS "Propriétaire refuse une demande" ON public.tenant_join_requests;
CREATE POLICY "Propriétaire refuse une demande" ON public.tenant_join_requests
  FOR UPDATE USING (auth.uid() = user_id OR public.is_superadmin() OR public.manages_property(property_id))
  WITH CHECK (auth.uid() = user_id OR public.is_superadmin() OR public.manages_property(property_id));
DROP POLICY IF EXISTS "Propriétaire supprime une demande" ON public.tenant_join_requests;
CREATE POLICY "Propriétaire supprime une demande" ON public.tenant_join_requests
  FOR DELETE USING (auth.uid() = user_id OR public.is_superadmin() OR public.manages_property(property_id));

-- Dépôt de la pièce d'identité : le locataire n'a pas de compte, il dépose dans « pending/ » (taille et type bornés).
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('tenant-documents', 'tenant-documents', FALSE, 5242880, ARRAY['application/pdf', 'image/jpeg', 'image/png', 'image/webp'])
ON CONFLICT (id) DO UPDATE SET file_size_limit = 5242880, allowed_mime_types = ARRAY['application/pdf', 'image/jpeg', 'image/png', 'image/webp'], public = FALSE;

DROP POLICY IF EXISTS "Dépôt de pièce d'identité par lien d'invitation" ON storage.objects;
CREATE POLICY "Dépôt de pièce d'identité par lien d'invitation" ON storage.objects
  FOR INSERT TO anon, authenticated
  WITH CHECK (bucket_id = 'tenant-documents' AND (storage.foldername(name))[1] = 'pending' AND (storage.foldername(name))[2] ~ '^[0-9a-f-]{36}$');

DROP POLICY IF EXISTS "Lecture des pièces d'identité par le propriétaire ou le gestionnaire" ON storage.objects;
CREATE POLICY "Lecture des pièces d'identité par le propriétaire ou le gestionnaire" ON storage.objects
  FOR SELECT TO authenticated
  USING (
    bucket_id = 'tenant-documents'
    AND (
      public.is_superadmin()
      OR EXISTS (
        SELECT 1 FROM public.tenant_invitations i
        WHERE i.id::text = (storage.foldername(name))[2]
          AND (i.user_id = auth.uid() OR public.manages_property(i.property_id))
      )
    )
  );

-- Soumission d'une demande : appelée uniquement par le serveur (clé service), jamais par le navigateur.
CREATE OR REPLACE FUNCTION public.submit_tenant_join(
  p_token TEXT, p_full_name TEXT, p_phone TEXT, p_email TEXT, p_profession TEXT,
  p_move_in DATE, p_pay_online BOOLEAN, p_doc_path TEXT
) RETURNS UUID AS $$
DECLARE
  inv public.tenant_invitations%ROWTYPE;
  taken INTEGER;
  rid UUID;
BEGIN
  SELECT * INTO inv FROM public.tenant_invitations WHERE token = p_token FOR UPDATE;
  IF NOT FOUND OR NOT inv.active OR inv.expires_at < now() THEN
    RAISE EXCEPTION 'Ce lien d''invitation n''est plus valide.';
  END IF;
  SELECT count(*) INTO taken FROM public.tenant_join_requests WHERE invitation_id = inv.id AND status IN ('pending', 'approved');
  IF taken >= inv.capacity THEN
    RAISE EXCEPTION 'Toutes les places de ce dossier sont déjà prises.';
  END IF;
  IF p_move_in > current_date THEN
    RAISE EXCEPTION 'La date d''entrée ne peut pas être dans le futur.';
  END IF;
  INSERT INTO public.tenant_join_requests (invitation_id, user_id, property_id, full_name, phone, email, profession, move_in_date, pay_online, id_document_path)
  VALUES (inv.id, inv.user_id, inv.property_id, left(trim(p_full_name), 120), left(trim(p_phone), 30), NULLIF(left(trim(COALESCE(p_email, '')), 160), ''), NULLIF(left(trim(COALESCE(p_profession, '')), 80), ''), p_move_in, COALESCE(p_pay_online, FALSE), p_doc_path)
  RETURNING id INTO rid;
  RETURN rid;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;
REVOKE ALL ON FUNCTION public.submit_tenant_join(TEXT, TEXT, TEXT, TEXT, TEXT, DATE, BOOLEAN, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.submit_tenant_join(TEXT, TEXT, TEXT, TEXT, TEXT, DATE, BOOLEAN, TEXT) TO service_role;

-- Validation en un clic : crée le locataire rattaché au bien + son contrat.
CREATE OR REPLACE FUNCTION public.approve_tenant_join_request(p_request_id UUID, p_payment_day INTEGER DEFAULT 5)
RETURNS UUID AS $$
DECLARE
  r public.tenant_join_requests%ROWTYPE;
  inv public.tenant_invitations%ROWTYPE;
  tid UUID;
BEGIN
  SELECT * INTO r FROM public.tenant_join_requests WHERE id = p_request_id AND status = 'pending' FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Cette demande n''est plus à traiter.'; END IF;
  IF NOT (auth.uid() = r.user_id OR public.is_superadmin() OR public.manages_property(r.property_id)) THEN
    RAISE EXCEPTION 'Accès refusé';
  END IF;
  SELECT * INTO inv FROM public.tenant_invitations WHERE id = r.invitation_id;

  INSERT INTO public.tenants (user_id, full_name, phone, email, profession, id_document_path, move_in_date, pay_online, created_by, status)
  VALUES (r.user_id, r.full_name, r.phone, r.email, r.profession, r.id_document_path, r.move_in_date, r.pay_online, auth.uid(), 'active')
  RETURNING id INTO tid;

  INSERT INTO public.contracts (user_id, property_id, tenant_id, start_date, rent_amount, deposit_amount, payment_day, status)
  VALUES (r.user_id, r.property_id, tid, r.move_in_date, inv.rent_amount, 0, GREATEST(1, LEAST(31, COALESCE(p_payment_day, 5))), 'active');

  UPDATE public.tenant_join_requests SET status = 'approved', tenant_id = tid, decided_at = now() WHERE id = r.id;
  RETURN tid;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;
REVOKE ALL ON FUNCTION public.approve_tenant_join_request(UUID, INTEGER) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.approve_tenant_join_request(UUID, INTEGER) TO authenticated;

-- 5. Paiements multi-types + quittances -------------------------------------------------------
ALTER TABLE public.payments
  ADD COLUMN IF NOT EXISTS kind TEXT NOT NULL DEFAULT 'rent',
  ADD COLUMN IF NOT EXISTS label TEXT;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'payments_kind_check') THEN
    ALTER TABLE public.payments ADD CONSTRAINT payments_kind_check CHECK (kind IN ('rent', 'electricity', 'water', 'other'));
  END IF;
END $$;

CREATE SEQUENCE IF NOT EXISTS public.receipt_number_seq;
CREATE TABLE IF NOT EXISTS public.receipts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  number TEXT NOT NULL UNIQUE,
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  property_id UUID REFERENCES public.properties(id) ON DELETE SET NULL,
  tenant_id UUID REFERENCES public.tenants(id) ON DELETE SET NULL,
  contract_id UUID REFERENCES public.contracts(id) ON DELETE SET NULL,
  payment_id UUID REFERENCES public.payments(id) ON DELETE SET NULL,
  kind TEXT NOT NULL CHECK (kind IN ('rent', 'electricity', 'water', 'other')),
  label TEXT,
  period_month TEXT NOT NULL,
  amount NUMERIC NOT NULL CHECK (amount >= 0),
  paid_at DATE NOT NULL,
  method TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_receipts_tenant ON public.receipts(tenant_id, period_month DESC);
CREATE INDEX IF NOT EXISTS idx_receipts_owner ON public.receipts(user_id, created_at DESC);
ALTER TABLE public.receipts ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Propriétaire lit ses quittances" ON public.receipts;
CREATE POLICY "Propriétaire lit ses quittances" ON public.receipts
  FOR SELECT USING (auth.uid() = user_id OR public.is_superadmin() OR public.manages_property(property_id));
-- Aucune écriture directe : les quittances naissent uniquement de record_payments (ci-dessous).

CREATE OR REPLACE FUNCTION public._record_payments(
  p_contract UUID, p_items JSONB, p_date DATE, p_method TEXT, p_reference TEXT
) RETURNS SETOF public.receipts AS $$
DECLARE
  c public.contracts%ROWTYPE;
  it JSONB;
  pid UUID;
  rec public.receipts%ROWTYPE;
  k TEXT;
  amt NUMERIC;
  per TEXT;
BEGIN
  SELECT * INTO c FROM public.contracts WHERE id = p_contract;
  IF NOT FOUND THEN RAISE EXCEPTION 'Contrat introuvable'; END IF;
  IF jsonb_typeof(p_items) <> 'array' OR jsonb_array_length(p_items) = 0 THEN RAISE EXCEPTION 'Aucun paiement à enregistrer'; END IF;
  IF jsonb_array_length(p_items) > 60 THEN RAISE EXCEPTION 'Trop de lignes à la fois'; END IF;

  FOR it IN SELECT * FROM jsonb_array_elements(p_items) LOOP
    k := it->>'kind';
    per := it->>'period';
    amt := (it->>'amount')::numeric;
    IF k NOT IN ('rent', 'electricity', 'water', 'other') THEN RAISE EXCEPTION 'Type de paiement invalide'; END IF;
    IF per !~ '^\d{4}-(0[1-9]|1[0-2])$' THEN RAISE EXCEPTION 'Mois invalide'; END IF;
    IF amt IS NULL OR amt <= 0 THEN RAISE EXCEPTION 'Montant invalide'; END IF;

    INSERT INTO public.payments (user_id, contract_id, property_id, tenant_id, amount, payment_date, period_month, payment_method, reference, status, kind, label)
    VALUES (c.user_id, c.id, c.property_id, c.tenant_id, amt, p_date, per, COALESCE(NULLIF(p_method, ''), 'especes'), NULLIF(p_reference, ''), 'received', k, NULLIF(left(it->>'label', 80), ''))
    RETURNING id INTO pid;

    INSERT INTO public.receipts (number, user_id, property_id, tenant_id, contract_id, payment_id, kind, label, period_month, amount, paid_at, method)
    VALUES ('QUIT-' || to_char(now(), 'YYYY') || '-' || lpad(nextval('public.receipt_number_seq')::text, 6, '0'),
            c.user_id, c.property_id, c.tenant_id, c.id, pid, k, NULLIF(left(it->>'label', 80), ''), per, amt, p_date, COALESCE(NULLIF(p_method, ''), 'especes'))
    RETURNING * INTO rec;
    RETURN NEXT rec;
  END LOOP;
  RETURN;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;
REVOKE ALL ON FUNCTION public._record_payments(UUID, JSONB, DATE, TEXT, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public._record_payments(UUID, JSONB, DATE, TEXT, TEXT) TO service_role;

-- Version navigateur : vérifie que l'appelant est le propriétaire, le gestionnaire du bien ou le superadmin.
CREATE OR REPLACE FUNCTION public.record_payments(
  p_contract UUID, p_items JSONB, p_date DATE DEFAULT current_date, p_method TEXT DEFAULT 'especes', p_reference TEXT DEFAULT NULL
) RETURNS SETOF public.receipts AS $$
DECLARE
  c public.contracts%ROWTYPE;
BEGIN
  SELECT * INTO c FROM public.contracts WHERE id = p_contract;
  IF NOT FOUND THEN RAISE EXCEPTION 'Contrat introuvable'; END IF;
  IF NOT (auth.uid() = c.user_id OR public.is_superadmin() OR public.manages_property(c.property_id)) THEN
    RAISE EXCEPTION 'Accès refusé';
  END IF;
  IF p_date > current_date THEN RAISE EXCEPTION 'La date de paiement ne peut pas être dans le futur.'; END IF;
  RETURN QUERY SELECT * FROM public._record_payments(p_contract, p_items, p_date, p_method, p_reference);
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;
REVOKE ALL ON FUNCTION public.record_payments(UUID, JSONB, DATE, TEXT, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.record_payments(UUID, JSONB, DATE, TEXT, TEXT) TO authenticated;

-- 6. Rappels : 3 avant et 3 après l'échéance ------------------------------------------------------
ALTER TABLE public.payment_reminders DROP CONSTRAINT IF EXISTS payment_reminders_kind_check;
ALTER TABLE public.payment_reminders ADD CONSTRAINT payment_reminders_kind_check
  CHECK (kind IN ('upcoming', 'due', 'late', 'before_3', 'before_2', 'before_1', 'after_1', 'after_2', 'after_3'));
