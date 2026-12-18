-- ==============================================================================
-- 0021 : Toute somme encaissée génère automatiquement sa quittance, quel que soit
-- l'endroit où le paiement est saisi (formulaire « Nouveau paiement », paiement en
-- ligne, enregistrement multi-mois). Le locataire la retrouve dans son compte.
-- Rattrape aussi les paiements déjà validés qui n'ont pas de quittance. Idempotent.
-- ==============================================================================
CREATE OR REPLACE FUNCTION public.auto_receipt_for_payment()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NEW.status IN ('received', 'completed', 'paid') AND COALESCE(NEW.amount, 0) > 0
     AND NOT EXISTS (SELECT 1 FROM public.receipts WHERE payment_id = NEW.id) THEN
    INSERT INTO public.receipts (number, user_id, property_id, tenant_id, contract_id, payment_id, kind, label, period_month, amount, paid_at, method)
    VALUES ('QUIT-' || to_char(now(), 'YYYY') || '-' || lpad(nextval('public.receipt_number_seq')::text, 6, '0'),
            NEW.user_id, NEW.property_id, NEW.tenant_id, NEW.contract_id, NEW.id,
            COALESCE(NEW.kind, 'rent'), NEW.label, NEW.period_month, NEW.amount, NEW.payment_date, NEW.payment_method);
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_auto_receipt ON public.payments;
CREATE TRIGGER trg_auto_receipt
  AFTER INSERT OR UPDATE OF status ON public.payments
  FOR EACH ROW EXECUTE FUNCTION public.auto_receipt_for_payment();

-- L'enregistrement multi-mois laisse maintenant le déclencheur créer la quittance.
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

    SELECT * INTO rec FROM public.receipts WHERE payment_id = pid;  -- créée par le déclencheur
    RETURN NEXT rec;
  END LOOP;
  RETURN;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

-- Quittances manquantes pour les paiements déjà validés (ex. mai).
INSERT INTO public.receipts (number, user_id, property_id, tenant_id, contract_id, payment_id, kind, label, period_month, amount, paid_at, method)
SELECT 'QUIT-' || to_char(now(), 'YYYY') || '-' || lpad(nextval('public.receipt_number_seq')::text, 6, '0'),
       p.user_id, p.property_id, p.tenant_id, p.contract_id, p.id, COALESCE(p.kind, 'rent'), p.label, p.period_month, p.amount, p.payment_date, p.payment_method
  FROM public.payments p
 WHERE p.status IN ('received', 'completed', 'paid') AND COALESCE(p.amount, 0) > 0
   AND NOT EXISTS (SELECT 1 FROM public.receipts r WHERE r.payment_id = p.id)
 ORDER BY p.payment_date, p.created_at;
