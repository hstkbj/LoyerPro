-- ==============================================================================
-- 0018 : Date d'encaissement par catégorie de logements (5 du mois par défaut).
-- Elle devient le jour d'échéance du contrat à la validation d'un locataire,
-- donc la date utilisée pour les rappels et relances. Idempotent.
-- ==============================================================================
ALTER TABLE public.rental_lots
  ADD COLUMN IF NOT EXISTS due_day INTEGER NOT NULL DEFAULT 5 CHECK (due_day BETWEEN 1 AND 31);

-- Sans jour imposé par le propriétaire, on reprend celui de la catégorie.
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

  INSERT INTO public.tenants (user_id, full_name, phone, email, profession, id_document_path, move_in_date, pay_online, created_by, status)
  VALUES (r.user_id, r.full_name, r.phone, r.email, r.profession, r.id_document_path, r.move_in_date, r.pay_online, auth.uid(), 'active')
  RETURNING id INTO tid;

  INSERT INTO public.contracts (user_id, property_id, tenant_id, start_date, rent_amount, deposit_amount, payment_day, status)
  VALUES (r.user_id, r.property_id, tid, r.move_in_date, inv.rent_amount, 0, GREATEST(1, LEAST(31, COALESCE(p_payment_day, lot_day, 5))), 'active');

  UPDATE public.tenant_join_requests SET status = 'approved', tenant_id = tid, decided_at = now() WHERE id = r.id;
  RETURN tid;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;
