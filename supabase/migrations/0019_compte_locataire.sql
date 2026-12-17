-- ==============================================================================
-- 0019 : Compte locataire créé automatiquement à l'inscription par lien d'invitation.
--  - rôle 'tenant' sur profiles
--  - tenant_join_requests.account_id / tenants.account_id : rattachent le locataire à son compte
--  - submit_tenant_join reçoit l'identifiant du compte ; approve_tenant_join_request le recopie
-- Idempotent.
-- ==============================================================================
ALTER TABLE public.profiles DROP CONSTRAINT IF EXISTS profiles_role_check;
ALTER TABLE public.profiles ADD CONSTRAINT profiles_role_check
  CHECK (role IN ('owner', 'agency', 'superadmin', 'gestionnaire', 'agent', 'tenant'));

CREATE OR REPLACE FUNCTION public.prevent_self_promotion_to_superadmin()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF auth.role() <> 'service_role' AND NOT public.is_superadmin() THEN
    IF TG_OP = 'INSERT' THEN
      IF NEW.role IN ('superadmin', 'gestionnaire', 'agent', 'tenant') THEN NEW.role := 'owner'; END IF;
    ELSE
      NEW.role := OLD.role;
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

ALTER TABLE public.tenant_join_requests ADD COLUMN IF NOT EXISTS account_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL;
ALTER TABLE public.tenants ADD COLUMN IF NOT EXISTS account_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS idx_join_requests_account ON public.tenant_join_requests(account_id);
CREATE INDEX IF NOT EXISTS idx_tenants_account ON public.tenants(account_id);

DROP FUNCTION IF EXISTS public.submit_tenant_join(TEXT, TEXT, TEXT, TEXT, TEXT, DATE, BOOLEAN, TEXT);
CREATE OR REPLACE FUNCTION public.submit_tenant_join(
  p_token TEXT, p_full_name TEXT, p_phone TEXT, p_email TEXT, p_profession TEXT,
  p_move_in DATE, p_pay_online BOOLEAN, p_doc_path TEXT, p_account_id UUID DEFAULT NULL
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
  INSERT INTO public.tenant_join_requests (invitation_id, user_id, property_id, full_name, phone, email, profession, move_in_date, pay_online, id_document_path, account_id)
  VALUES (inv.id, inv.user_id, inv.property_id, left(trim(p_full_name), 120), left(trim(p_phone), 30), NULLIF(left(trim(COALESCE(p_email, '')), 160), ''), NULLIF(left(trim(COALESCE(p_profession, '')), 80), ''), p_move_in, COALESCE(p_pay_online, FALSE), p_doc_path, p_account_id)
  RETURNING id INTO rid;
  RETURN rid;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;
REVOKE ALL ON FUNCTION public.submit_tenant_join(TEXT, TEXT, TEXT, TEXT, TEXT, DATE, BOOLEAN, TEXT, UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.submit_tenant_join(TEXT, TEXT, TEXT, TEXT, TEXT, DATE, BOOLEAN, TEXT, UUID) TO service_role;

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

  INSERT INTO public.contracts (user_id, property_id, tenant_id, start_date, rent_amount, deposit_amount, payment_day, status)
  VALUES (r.user_id, r.property_id, tid, r.move_in_date, inv.rent_amount, 0, GREATEST(1, LEAST(31, COALESCE(p_payment_day, lot_day, 5))), 'active');

  UPDATE public.tenant_join_requests SET status = 'approved', tenant_id = tid, decided_at = now() WHERE id = r.id;
  RETURN tid;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;
